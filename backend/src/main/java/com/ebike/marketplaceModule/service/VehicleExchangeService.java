package com.ebike.marketplaceModule.service;

import com.ebike.authModule.repository.UserRepository;
import com.ebike.marketplaceModule.dto.ExchangeDtos;
import com.ebike.notificationModule.service.NotificationStreamService;
import java.math.BigDecimal;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;

@Service
public class VehicleExchangeService {
    private static final Set<String> OPEN_REQUESTS=Set.of("PENDING","COUNTERED");
    private static final Set<String> ACTIVE_TRANSACTIONS=Set.of("AGREED","VIEWING_PENDING","INSPECTION_PENDING","PAYMENT_PENDING","HANDOVER_PENDING","CANCELLATION_REQUESTED","DISPUTED");
    private final JdbcTemplate jdbc;
    private final UserRepository users;
    private final NotificationStreamService stream;

    public VehicleExchangeService(JdbcTemplate jdbc,UserRepository users,NotificationStreamService stream) {
        this.jdbc=jdbc;this.users=users;this.stream=stream;
    }

    @Transactional
    public Map<String,Object> create(String username,ExchangeDtos.Create input) {
        long actor=user(username);
        if(input.offeredListingId().equals(input.requestedListingId()))throw bad("Cần chọn hai xe khác nhau.");
        List<Map<String,Object>> listings=jdbc.queryForList("""
            select id,public_id,seller_id,status,exchange_allowed from marketplace.vehicle_listings
            where public_id in (?,?) order by id for update
            """,input.offeredListingId(),input.requestedListingId());
        if(listings.size()!=2)throw bad("Không tìm thấy đủ hai xe để trao đổi.");
        Map<String,Object> offered=listings.stream().filter(row->input.offeredListingId().equals(row.get("public_id"))).findFirst().orElseThrow();
        Map<String,Object> requested=listings.stream().filter(row->input.requestedListingId().equals(row.get("public_id"))).findFirst().orElseThrow();
        long recipient=num(requested,"seller_id");
        if(num(offered,"seller_id")!=actor)throw forbidden("Chỉ có thể đề xuất xe do bạn đăng.");
        if(actor==recipient)throw bad("Bạn không thể trao đổi xe với chính mình.");
        requireExchangeable(offered);requireExchangeable(requested);
        ensureNoActiveTrade(num(offered,"id"),num(requested,"id"));
        Boolean duplicate=jdbc.queryForObject("""
            select exists(select 1 from marketplace.exchange_requests
              where initiator_id=? and offered_listing_id=? and requested_listing_id=? and status in ('PENDING','COUNTERED'))
            """,Boolean.class,actor,offered.get("id"),requested.get("id"));
        if(Boolean.TRUE.equals(duplicate))throw conflict("Bạn đã có đề nghị đang chờ cho cặp xe này.");
        Long payer=payer(input.payer(),input.amount(),actor,recipient);
        UUID publicId=UUID.randomUUID();
        Long requestId=jdbc.queryForObject("""
            insert into marketplace.exchange_requests(public_id,initiator_id,recipient_id,offered_listing_id,requested_listing_id)
            values (?,?,?,?,?) returning id
            """,Long.class,publicId,actor,recipient,offered.get("id"),requested.get("id"));
        Long offerId=insertOffer(requestId,1,actor,payer,input.amount(),input.message());
        jdbc.update("update marketplace.exchange_requests set current_offer_id=? where id=?",offerId,requestId);
        notice(recipient,publicId,"Có đề nghị trao đổi xe mới","Xem hai xe, tiền bù và phản hồi đề nghị.");
        return detail(username,publicId);
    }

    @Transactional
    public Map<String,Object> counter(String username,UUID id,ExchangeDtos.Counter input) {
        long actor=user(username);
        Map<String,Object> request=lockedRequest(id,actor);
        requireOpen(request);
        Map<String,Object> current=currentOffer(request);
        if(num(current,"proposer_id")==actor)throw forbidden("Hãy chờ đối phương phản hồi phương án hiện tại.");
        List<Map<String,Object>> listings=lockedListings(num(request,"offered_listing_id"),num(request,"requested_listing_id"));
        listings.forEach(this::requireExchangeable);
        ensureNoActiveTrade(num(request,"offered_listing_id"),num(request,"requested_listing_id"));
        Long payer=payer(input.payer(),input.amount(),num(request,"initiator_id"),num(request,"recipient_id"));
        Long offerId=insertOffer(num(request,"id"),((Number)current.get("version")).intValue()+1,actor,payer,input.amount(),input.message());
        jdbc.update("update marketplace.exchange_requests set current_offer_id=?,status='COUNTERED',updated_at=now() where id=?",offerId,request.get("id"));
        notice(other(request,actor),id,"Có phương án trao đổi mới","Đối phương đã đề nghị lại điều kiện trao đổi xe.");
        return detail(username,id);
    }

    @Transactional
    public Map<String,Object> reject(String username,UUID id) {
        long actor=user(username);Map<String,Object> request=lockedRequest(id,actor);requireResponder(request,actor);
        jdbc.update("update marketplace.exchange_requests set status='REJECTED',updated_at=now() where id=?",request.get("id"));
        notice(other(request,actor),id,"Đề nghị trao đổi đã bị từ chối","Không có giao dịch trao đổi nào được tạo.");
        return detail(username,id);
    }

    @Transactional
    public Map<String,Object> withdraw(String username,UUID id) {
        long actor=user(username);Map<String,Object> request=lockedRequest(id,actor);requireOpen(request);
        if(actor!=num(request,"initiator_id"))throw forbidden("Chỉ người gửi đề nghị ban đầu được rút đề nghị.");
        jdbc.update("update marketplace.exchange_requests set status='WITHDRAWN',updated_at=now() where id=?",request.get("id"));
        notice(num(request,"recipient_id"),id,"Đề nghị trao đổi đã được rút","Đối phương đã rút đề nghị trước khi có thỏa thuận.");
        return detail(username,id);
    }

    @Transactional
    public Map<String,Object> accept(String username,UUID id) {
        long actor=user(username);Map<String,Object> request=lockedRequest(id,actor);requireResponder(request,actor);
        long offered=num(request,"offered_listing_id"),requested=num(request,"requested_listing_id");
        List<Map<String,Object>> listings=lockedListings(offered,requested);
        if(listings.size()!=2)throw conflict("Một trong hai tin đăng không còn tồn tại.");
        listings.forEach(this::requireExchangeable);
        if(listings.stream().noneMatch(row->num(row,"id")==offered&&num(row,"seller_id")==num(request,"initiator_id"))
            ||listings.stream().noneMatch(row->num(row,"id")==requested&&num(row,"seller_id")==num(request,"recipient_id")))
            throw conflict("Chủ sở hữu tin đăng đã thay đổi.");
        ensureNoActiveTrade(offered,requested);
        Map<String,Object> offer=currentOffer(request);
        UUID transactionPublicId=UUID.randomUUID();
        Long txId=jdbc.queryForObject("""
            insert into marketplace.exchange_transactions(public_id,request_id,initiator_id,recipient_id,
                offered_listing_id,requested_listing_id,agreed_offer_id)
            values (?,?,?,?,?,?,?) returning id
            """,Long.class,transactionPublicId,request.get("id"),request.get("initiator_id"),request.get("recipient_id"),offered,requested,offer.get("id"));
        jdbc.update("update marketplace.exchange_requests set status='AGREED',updated_at=now() where id=?",request.get("id"));
        jdbc.update("update marketplace.vehicle_listings set status='RESERVED',updated_at=now() where id in (?,?)",offered,requested);
        jdbc.update("""
            update marketplace.exchange_requests set status='EXPIRED',updated_at=now()
            where id<>? and status in ('PENDING','COUNTERED')
              and (offered_listing_id in (?,?) or requested_listing_id in (?,?))
            """,request.get("id"),offered,requested,offered,requested);
        history(txId,actor,null,"AGREED","Hai bên đã thống nhất điều kiện; chưa bàn giao xe.");
        notice(num(request,"initiator_id"),id,"Đã thỏa thuận trao đổi xe","Hai xe đã được giữ để hai bên kiểm tra và bàn giao.");
        notice(num(request,"recipient_id"),id,"Đã thỏa thuận trao đổi xe","Hai xe đã được giữ để hai bên kiểm tra và bàn giao.");
        return detail(username,id);
    }

    @Transactional(readOnly=true)
    public List<Map<String,Object>> list(String username) {
        long actor=user(username);
        return jdbc.queryForList("""
            select public_id from marketplace.exchange_requests where initiator_id=? or recipient_id=?
            order by updated_at desc limit 100
            """,actor,actor).stream().map(row->detail(username,(UUID)row.get("public_id"))).toList();
    }

    @Transactional(readOnly=true)
    public Map<String,Object> detail(String username,UUID id) {
        long actor=user(username);Map<String,Object> request=lockedRequestRead(id,actor);
        long requestId=num(request,"id");
        Map<String,Object> result=one("""
            select r.public_id as "publicId",r.status,r.initiator_id as "initiatorId",r.recipient_id as "recipientId",
              r.current_offer_id as "currentOfferId",r.created_at as "createdAt",r.updated_at as "updatedAt",
              a.public_id as "offeredListingPublicId",a.title as "offeredTitle",a.price as "offeredPrice",a.status as "offeredStatus",
              (select public_url from marketplace.vehicle_images where listing_id=a.id and moderation_status='APPROVED' order by primary_image desc,sort_order,id limit 1) as "offeredImageUrl",
              b.public_id as "requestedListingPublicId",b.title as "requestedTitle",b.price as "requestedPrice",b.status as "requestedStatus",
              (select public_url from marketplace.vehicle_images where listing_id=b.id and moderation_status='APPROVED' order by primary_image desc,sort_order,id limit 1) as "requestedImageUrl",
              coalesce(nullif(trim(concat_ws(' ',iu.first_name,iu.last_name)),''),iu.username) as "initiatorName",
              coalesce(nullif(trim(concat_ws(' ',ru.first_name,ru.last_name)),''),ru.username) as "recipientName"
            from marketplace.exchange_requests r
            join marketplace.vehicle_listings a on a.id=r.offered_listing_id
            join marketplace.vehicle_listings b on b.id=r.requested_listing_id
            join ebike_auth.users iu on iu.id=r.initiator_id
            join ebike_auth.users ru on ru.id=r.recipient_id where r.id=?
            """,requestId);
        result.put("offers",jdbc.queryForList("""
            select id,version,proposer_id as "proposerId",payer_id as "payerId",amount,message,created_at as "createdAt"
            from marketplace.exchange_offers where request_id=? order by version
            """,requestId));
        List<Map<String,Object>> transactions=jdbc.queryForList("""
            select id,public_id as "publicId",status,cancellation_requested_by as "cancellationRequestedBy",
              cancellation_reason as "cancellationReason",created_at as "createdAt",updated_at as "updatedAt",completed_at as "completedAt"
            from marketplace.exchange_transactions where request_id=?
            """,requestId);
        if(!transactions.isEmpty()) {
            Map<String,Object> transaction=new LinkedHashMap<>(transactions.get(0));long txId=num(transaction,"id");transaction.remove("id");
            transaction.put("confirmations",jdbc.queryForList("""
                select user_id as "userId",kind,created_at as "createdAt" from marketplace.exchange_confirmations
                where transaction_id=? order by created_at
                """,txId));
            transaction.put("history",jdbc.queryForList("""
                select actor_id as "actorId",from_status as "fromStatus",to_status as "toStatus",note,created_at as "createdAt"
                from marketplace.exchange_status_history where transaction_id=? order by created_at
                """,txId));
            transaction.put("viewings",jdbc.queryForList("""
                select vr.public_id as "requestPublicId",l.public_id as "listingPublicId",vr.status,
                  vr.created_at as "createdAt" from marketplace.viewing_requests vr
                join marketplace.vehicle_listings l on l.id=vr.listing_id
                where vr.listing_id in (?,?) and vr.buyer_id in (?,?) and vr.seller_id in (?,?)
                order by vr.created_at desc
                """,request.get("offered_listing_id"),request.get("requested_listing_id"),
                request.get("initiator_id"),request.get("recipient_id"),request.get("initiator_id"),request.get("recipient_id")));
            result.put("transaction",transaction);
        } else result.put("transaction",null);
        return result;
    }

    @Transactional
    public Map<String,Object> advance(String username,UUID id,ExchangeDtos.Advance step) {
        long actor=user(username);Map<String,Object> request=lockedRequest(id,actor);Map<String,Object> tx=lockedTransaction(request);
        String current=(String)tx.get("status");
        String next=switch(step) {
            case START_VIEWING -> {if(!"AGREED".equals(current))throw conflict("Giao dịch không còn ở bước thỏa thuận.");yield "VIEWING_PENDING";}
            case START_INSPECTION -> {if(!"VIEWING_PENDING".equals(current))throw conflict("Hãy chuyển sang bước xem xe trước.");yield "INSPECTION_PENDING";}
        };
        changeStatus(tx,actor,next,step==ExchangeDtos.Advance.START_VIEWING?"Hai bên có thể đặt lịch xem cả hai xe.":"Chờ hai bên xác nhận đã kiểm tra xe và giấy tờ.");
        notice(other(request,actor),id,"Tiến độ trao đổi xe đã cập nhật","Mở giao dịch để xem bước tiếp theo.");
        return detail(username,id);
    }

    @Transactional
    public Map<String,Object> confirm(String username,UUID id,ExchangeDtos.Confirmation kind) {
        long actor=user(username);Map<String,Object> request=lockedRequest(id,actor);Map<String,Object> tx=lockedTransaction(request);
        String current=(String)tx.get("status");
        String required=switch(kind) {case INSPECTION -> "INSPECTION_PENDING";case PAYMENT -> "PAYMENT_PENDING";case HANDOVER -> "HANDOVER_PENDING";};
        if(!required.equals(current))throw conflict("Bước xác nhận này chưa sẵn sàng hoặc đã kết thúc.");
        jdbc.update("insert into marketplace.exchange_confirmations(transaction_id,user_id,kind) values (?,?,?) on conflict do nothing",tx.get("id"),actor,kind.name());
        Integer count=jdbc.queryForObject("select count(*) from marketplace.exchange_confirmations where transaction_id=? and kind=?",Integer.class,tx.get("id"),kind.name());
        if(count!=null&&count==2) {
            String next=nextStatus(kind,amount(request));
            if("COMPLETED".equals(next)) {
                int updated=jdbc.update("update marketplace.vehicle_listings set status='EXCHANGED',updated_at=now() where id in (?,?) and status='RESERVED'",request.get("offered_listing_id"),request.get("requested_listing_id"));
                if(updated!=2)throw conflict("Tình trạng một trong hai xe đã thay đổi; chưa thể hoàn tất.");
                jdbc.update("update marketplace.exchange_requests set status='COMPLETED',updated_at=now() where id=?",request.get("id"));
            }
            changeStatus(tx,actor,next,"Hai bên đã xác nhận "+switch(kind) {case INSPECTION -> "kiểm tra xe và giấy tờ";case PAYMENT -> "việc xử lý tiền bù ngoài nền tảng";case HANDOVER -> "bàn giao cả hai xe";});
        }
        notice(other(request,actor),id,"Có xác nhận mới cho giao dịch trao đổi","Xem tiến độ và xác nhận phần việc của bạn nếu đã hoàn tất thực tế.");
        return detail(username,id);
    }

    @Transactional
    public Map<String,Object> cancel(String username,UUID id,String reason) {
        long actor=user(username);Map<String,Object> request=lockedRequest(id,actor);Map<String,Object> tx=lockedTransaction(request);
        if(!ACTIVE_TRANSACTIONS.contains(tx.get("status"))||"CANCELLATION_REQUESTED".equals(tx.get("status")))
            throw conflict("Giao dịch không thể gửi thêm yêu cầu hủy lúc này.");
        jdbc.update("update marketplace.exchange_transactions set cancellation_requested_by=?,cancellation_reason=? where id=?",actor,reason.trim(),tx.get("id"));
        changeStatus(tx,actor,"CANCELLATION_REQUESTED",reason.trim());
        notice(other(request,actor),id,"Đối phương đề nghị hủy trao đổi","Bạn cần chấp nhận hủy hoặc báo tranh chấp.");
        return detail(username,id);
    }

    @Transactional
    public Map<String,Object> respondCancellation(String username,UUID id,boolean accept) {
        long actor=user(username);Map<String,Object> request=lockedRequest(id,actor);Map<String,Object> tx=lockedTransaction(request);
        if(!Set.of("CANCELLATION_REQUESTED","DISPUTED").contains(tx.get("status")))throw conflict("Không có yêu cầu hủy cần phản hồi.");
        if(actor==num(tx,"cancellation_requested_by"))throw forbidden("Đối phương cần phản hồi yêu cầu hủy.");
        if(accept) {
            changeStatus(tx,actor,"CANCELLED","Hai bên đồng ý hủy trao đổi.");
            jdbc.update("update marketplace.exchange_requests set status='CANCELLED',updated_at=now() where id=?",request.get("id"));
            jdbc.update("update marketplace.vehicle_listings set status='PUBLISHED',updated_at=now() where id in (?,?) and status='RESERVED'",request.get("offered_listing_id"),request.get("requested_listing_id"));
        } else {
            changeStatus(tx,actor,"DISPUTED","Đối phương chưa đồng ý hủy; cần xử lý tranh chấp.");
        }
        notice(other(request,actor),id,accept?"Giao dịch trao đổi đã hủy":"Có tranh chấp về hủy trao đổi","Xem trạng thái giao dịch và liên hệ hỗ trợ nếu cần.");
        return detail(username,id);
    }

    private Long insertOffer(long requestId,int version,long proposer,Long payer,BigDecimal amount,String message) {
        return jdbc.queryForObject("""
            insert into marketplace.exchange_offers(request_id,version,proposer_id,payer_id,amount,message)
            values (?,?,?,?,?,?) returning id
            """,Long.class,requestId,version,proposer,payer,amount,clean(message));
    }
    static Long payer(ExchangeDtos.Payer payer,BigDecimal amount,long initiator,long recipient) {
        if(payer==null||amount==null||amount.signum()<0||amount.stripTrailingZeros().scale()>0)
            throw bad("Số tiền bù phải là số nguyên không âm và có bên trả hợp lệ.");
        if(amount.signum()==0) {
            if(payer!=ExchangeDtos.Payer.NONE)throw bad("Không có tiền bù thì chọn Không có tiền bù.");
            return null;
        }
        if(payer==ExchangeDtos.Payer.NONE)throw bad("Hãy chọn bên trả tiền bù.");
        return payer==ExchangeDtos.Payer.INITIATOR?initiator:recipient;
    }
    static String nextStatus(ExchangeDtos.Confirmation kind,BigDecimal amount) {
        return switch(kind) {
            case INSPECTION -> amount.signum()>0?"PAYMENT_PENDING":"HANDOVER_PENDING";
            case PAYMENT -> "HANDOVER_PENDING";
            case HANDOVER -> "COMPLETED";
        };
    }
    private void requireExchangeable(Map<String,Object> listing) {
        if(!"PUBLISHED".equals(listing.get("status"))||!Boolean.TRUE.equals(listing.get("exchange_allowed")))
            throw conflict("Cả hai tin phải đang công khai và cho phép trao đổi.");
    }
    private List<Map<String,Object>> lockedListings(long offered,long requested) {
        return jdbc.queryForList("""
            select id,status,exchange_allowed,seller_id from marketplace.vehicle_listings
            where id in (?,?) order by id for update
            """,offered,requested);
    }
    private void ensureNoActiveTrade(long offered,long requested) {
        Integer purchases=jdbc.queryForObject("""
            select count(*) from marketplace.transactions where listing_id in (?,?)
            and status not in ('COMPLETED','CANCELLED','REFUNDED')
            """,Integer.class,offered,requested);
        Integer exchanges=jdbc.queryForObject("""
            select count(*) from marketplace.exchange_transactions where
            (offered_listing_id in (?,?) or requested_listing_id in (?,?))
            and status not in ('COMPLETED','CANCELLED')
            """,Integer.class,offered,requested,offered,requested);
        if((purchases!=null&&purchases>0)||(exchanges!=null&&exchanges>0))throw conflict("Một trong hai xe đã có giao dịch đang xử lý.");
    }
    private void requireOpen(Map<String,Object> request) {
        if(!OPEN_REQUESTS.contains(request.get("status")))throw conflict("Đề nghị trao đổi không còn chờ phản hồi.");
    }
    private void requireResponder(Map<String,Object> request,long actor) {
        requireOpen(request);
        if(num(currentOffer(request),"proposer_id")==actor)throw forbidden("Chỉ người nhận phương án hiện tại mới được phản hồi.");
    }
    private Map<String,Object> currentOffer(Map<String,Object> request) {
        return one("select * from marketplace.exchange_offers where id=? and request_id=?",request.get("current_offer_id"),request.get("id"));
    }
    private Map<String,Object> lockedRequest(UUID id,long actor) {
        Map<String,Object> request=one("select * from marketplace.exchange_requests where public_id=? for update",id);
        member(request,actor);return request;
    }
    private Map<String,Object> lockedRequestRead(UUID id,long actor) {
        Map<String,Object> request=one("select * from marketplace.exchange_requests where public_id=?",id);
        member(request,actor);return request;
    }
    private Map<String,Object> lockedTransaction(Map<String,Object> request) {
        return one("select * from marketplace.exchange_transactions where request_id=? for update",request.get("id"));
    }
    private void member(Map<String,Object> request,long actor) {
        if(actor!=num(request,"initiator_id")&&actor!=num(request,"recipient_id"))throw forbidden("Chỉ hai người trao đổi xe được xem giao dịch này.");
    }
    private long other(Map<String,Object> request,long actor) {return actor==num(request,"initiator_id")?num(request,"recipient_id"):num(request,"initiator_id");}
    private BigDecimal amount(Map<String,Object> request) {return (BigDecimal)currentOffer(request).get("amount");}
    private void changeStatus(Map<String,Object> tx,long actor,String next,String note) {
        String previous=(String)tx.get("status");
        jdbc.update("update marketplace.exchange_transactions set status=?,updated_at=now(),completed_at=case when ?='COMPLETED' then now() else completed_at end where id=?",next,next,tx.get("id"));
        history(num(tx,"id"),actor,previous,next,note);
    }
    private void history(long tx,long actor,String from,String to,String note) {
        jdbc.update("insert into marketplace.exchange_status_history(transaction_id,actor_id,from_status,to_status,note) values (?,?,?,?,?)",tx,actor,from,to,note);
    }
    private void notice(long recipient,UUID requestId,String title,String message) {
        jdbc.update("insert into ebike_user.notifications(user_id,type,title,message,target_url,created_at) values (?,'EXCHANGE',?,?,?,now() at time zone 'Asia/Ho_Chi_Minh')",
            recipient,title,message,"/exchanges?request="+requestId);
        if(TransactionSynchronizationManager.isSynchronizationActive())TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCommit() {stream.sendUnreadCount(recipient);}
        });
    }
    private long user(String username) {
        return users.findByUsername(username).or(()->users.findByEmail(username))
            .filter(person->Boolean.TRUE.equals(person.getActive()))
            .orElseThrow(()->new ResponseStatusException(HttpStatus.UNAUTHORIZED,"Vui lòng đăng nhập.")).getId();
    }
    private static long num(Map<String,Object> row,String key) {return ((Number)row.get(key)).longValue();}
    private Map<String,Object> one(String sql,Object...arguments) {
        List<Map<String,Object>> rows=jdbc.queryForList(sql,arguments);
        if(rows.isEmpty())throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Không tìm thấy đề nghị hoặc giao dịch trao đổi.");
        return new LinkedHashMap<>(rows.get(0));
    }
    private static String clean(String text) {return text==null||text.isBlank()?null:text.trim();}
    private static ResponseStatusException bad(String message) {return new ResponseStatusException(HttpStatus.BAD_REQUEST,message);}
    private static ResponseStatusException conflict(String message) {return new ResponseStatusException(HttpStatus.CONFLICT,message);}
    private static ResponseStatusException forbidden(String message) {return new ResponseStatusException(HttpStatus.FORBIDDEN,message);}
}
