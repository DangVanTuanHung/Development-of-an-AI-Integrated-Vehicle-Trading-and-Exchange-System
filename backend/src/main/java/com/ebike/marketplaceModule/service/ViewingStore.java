package com.ebike.marketplaceModule.service;

import com.ebike.authModule.repository.UserRepository;
import com.ebike.marketplaceModule.dto.ViewingDtos.*;
import com.ebike.marketplaceModule.service.ViewingPlanner.*;
import com.ebike.notificationModule.service.NotificationStreamService;
import java.sql.Timestamp;
import java.time.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ViewingStore {
    @org.springframework.beans.factory.annotation.Value("${app.viewings.proposal-response-hours:24}")
    private int responseHours=24;
    private final com.fasterxml.jackson.databind.ObjectMapper json = new com.fasterxml.jackson.databind.ObjectMapper();
    private Instant proposalExpiry(Instant start) { return start.isBefore(Instant.now().plus(Duration.ofHours(Math.max(1,responseHours)))) ? start : Instant.now().plus(Duration.ofHours(Math.max(1,responseHours))); }
    private final JdbcTemplate jdbc;
    private final UserRepository users;
    private final NotificationStreamService stream;
    private static final Set<String> CLOSED = Set.of("CANCELLED","EXPIRED","COMPLETED","NO_SHOW");
    public ViewingStore(JdbcTemplate jdbc, UserRepository users, NotificationStreamService stream) {
        this.jdbc=jdbc; this.users=users; this.stream=stream;
    }
    public long user(String username) {
        return users.findByUsername(username).or(() -> users.findByEmail(username))
            .filter(u -> Boolean.TRUE.equals(u.getActive()))
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED,"Vui lòng đăng nhập.")).getId();
    }
    @Transactional
    public Map<String,Object> create(String username, CreateInput input) {
        long buyer=user(username);
        if (input.durationMinutes()%15!=0) throw bad("Thời lượng cần là bội số của 15 phút.");
        Map<String,Object> listing=one("select id,seller_id,status from marketplace.vehicle_listings where public_id=? for update",input.listingId());
        long seller=num(listing,"seller_id");
        if (buyer==seller) throw bad("Bạn không thể đặt lịch xem tin của chính mình.");
        if (!"PUBLISHED".equals(listing.get("status"))
                && !("RESERVED".equals(listing.get("status")) && exchangeViewing(num(listing,"id"),buyer,seller)))
            throw conflict("Tin đăng không còn nhận lịch xem xe.");
        List<UUID> existing=jdbc.queryForList("select public_id from marketplace.viewing_requests where listing_id=? and buyer_id=? and status not in ('CANCELLED','EXPIRED','COMPLETED','NO_SHOW')",UUID.class,listing.get("id"),buyer);
        if (!existing.isEmpty()) return detail(username,existing.get(0));
        UUID id=UUID.randomUUID();
        jdbc.update("insert into marketplace.viewing_requests(public_id,listing_id,buyer_id,seller_id,duration_minutes,last_note,buyer_note) values (?,?,?,?,?,?,?)",
            id,listing.get("id"),buyer,seller,input.durationMinutes(),clean(input.note()),clean(input.note()));
        Map<String,Object> request=locked(username,id);
        applyAvailability(request,buyer,input.availability());
        notice(seller,id,"Có yêu cầu xem xe mới","Người mua đã gửi thời gian rảnh. Hãy chọn lịch rảnh và địa điểm bạn chấp nhận.");
        return detail(username,id);
    }
    @Transactional(readOnly=true)
    public List<Map<String,Object>> list(String username) {
        long actor=user(username);
        return jdbc.queryForList("""
            select r.public_id as "publicId",l.public_id as "listingPublicId",l.title as "listingTitle",
              vi.public_url as "listingImageUrl",l.price as "listingPrice",l.province as "listingProvince",
              r.status,r.round,r.duration_minutes as "durationMinutes",r.updated_at as "updatedAt",
              r.negotiation->>'reason' as "negotiationReason",r.last_note as "lastNote",
              (select v.reason from marketplace.appointment_proposals rejected
                join marketplace.proposal_responses v on v.proposal_id=rejected.id and v.decision='REJECT'
                where rejected.request_id=r.id order by v.created_at desc limit 1) as "lastRejectionReason",
              exists(select 1 from marketplace.appointment_proposals pending
                join marketplace.proposal_responses v on v.proposal_id=pending.id and v.decision='ACCEPT' and v.user_id=?
                where pending.request_id=r.id and pending.status='PENDING') as "hasMyConfirmation",
              case when r.buyer_id=? then 'BUYER' else 'SELLER' end as "myRole",
              a.starts_at as "startsAt",a.ends_at as "endsAt",ml.label as "locationLabel"
            from marketplace.viewing_requests r join marketplace.vehicle_listings l on l.id=r.listing_id
            left join lateral (select public_url from marketplace.vehicle_images
              where listing_id=l.id and moderation_status='APPROVED' and mime_type like 'image/%'
              order by primary_image desc,sort_order,id limit 1) vi on true
            left join marketplace.viewing_appointments a on a.request_id=r.id and a.status='CONFIRMED'
            left join marketplace.appointment_proposals p on p.id=a.proposal_id
            left join marketplace.meeting_locations ml on ml.id=p.location_id
            where r.buyer_id=? or r.seller_id=? order by r.updated_at desc
            """,actor,actor,actor,actor);
    }
    @Transactional(readOnly=true)
    public Map<String,Object> detail(String username, UUID publicId) {
        long actor=user(username);
        Map<String,Object> request=one("select * from marketplace.viewing_requests where public_id=?",publicId);
        member(request,actor);
        Map<String,Object> result=one("""
            select r.public_id as "publicId",l.public_id as "listingPublicId",l.title as "listingTitle",
              vi.public_url as "listingImageUrl",l.province as "listingProvince",
              r.buyer_id as "buyerId",r.seller_id as "sellerId",r.duration_minutes as "durationMinutes",
              l.price as "listingPrice",l.status as "listingStatus",r.buyer_note as "buyerNote",r.negotiation,r.outcome_by as "outcomeBy",r.outcome_note as "outcomeNote",
              r.status,r.round,r.revision,r.last_note as "lastNote",r.created_at as "createdAt",r.expires_at as "expiresAt",
              coalesce(nullif(trim(b.first_name||' '||b.last_name),''),b.username) as "buyerName",
              b.phone_number as "buyerPhone",
              coalesce(nullif(trim(s.first_name||' '||s.last_name),''),s.username) as "sellerName",
              s.phone_number as "sellerPhone"
            from marketplace.viewing_requests r join marketplace.vehicle_listings l on l.id=r.listing_id
            join ebike_auth.users b on b.id=r.buyer_id join ebike_auth.users s on s.id=r.seller_id
            left join lateral (select public_url from marketplace.vehicle_images
              where listing_id=l.id and moderation_status='APPROVED' and mime_type like 'image/%'
              order by primary_image desc,sort_order,id limit 1) vi on true
            where r.id=?
            """,request.get("id"));
        Object negotiation=result.get("negotiation");
        if (negotiation!=null) try { result.put("negotiation",json.readValue(negotiation.toString(),Map.class)); }
        catch (Exception ignored) { result.put("negotiation",null); }
        result.put("myRole",actor==num(request,"buyer_id")?"BUYER":"SELLER");
        result.put("availability",jdbc.queryForList("select user_id as \"userId\",starts_at as \"startsAt\",ends_at as \"endsAt\",preferred from marketplace.user_availability where request_id=? order by starts_at",request.get("id")));
        result.put("locations",jdbc.queryForList("""
            select id,owner_id as "ownerId",label,address,latitude,longitude,buyer_accepted as "buyerAccepted",seller_accepted as "sellerAccepted"
            from marketplace.meeting_locations where request_id=? order by id
            """,request.get("id")));
        result.put("proposals",jdbc.queryForList("""
            select p.public_id as "publicId",p.starts_at as "startsAt",p.ends_at as "endsAt",p.round,p.id as "version",p.expires_at as "expiresAt",p.status,p.manual,
              p.ai_used as "aiUsed",p.explanation,ml.id as "locationId",ml.label as "locationLabel",ml.address,ml.latitude,ml.longitude,
              exists(select 1 from marketplace.proposal_responses v where v.proposal_id=p.id and v.user_id=? and v.decision='ACCEPT') as "buyerAccepted",
              exists(select 1 from marketplace.proposal_responses v where v.proposal_id=p.id and v.user_id=? and v.decision='ACCEPT') as "sellerAccepted",
              (select v.reason from marketplace.proposal_responses v where v.proposal_id=p.id and v.decision='REJECT' limit 1) as "rejectionReason",
              (select v.note from marketplace.proposal_responses v where v.proposal_id=p.id and v.decision='REJECT' limit 1) as "rejectionNote"
            from marketplace.appointment_proposals p join marketplace.meeting_locations ml on ml.id=p.location_id
            where p.request_id=? order by p.created_at desc,p.starts_at,ml.id
            """,request.get("buyer_id"),request.get("seller_id"),request.get("id")));
        var appointments=jdbc.queryForList("""
            select a.public_id as "publicId",a.starts_at as "startsAt",a.ends_at as "endsAt",a.status,
              ml.label as "locationLabel",ml.address,ml.latitude,ml.longitude
            from marketplace.viewing_appointments a join marketplace.appointment_proposals p on p.id=a.proposal_id
            join marketplace.meeting_locations ml on ml.id=p.location_id
            where a.request_id=? order by a.created_at desc limit 1
            """,request.get("id"));
        result.put("appointment",appointments.isEmpty()?null:appointments.get(0));
        return result;
    }
    @Transactional
    public Map<String,Object> availability(String username, UUID id, AvailabilityInput input) {
        long actor=user(username); Map<String,Object> request=locked(username,id); active(request);
        if ("CONFIRMED".equals(request.get("status"))) throw conflict("Hãy chọn Đổi lịch trước khi cập nhật thời gian đã xác nhận.");
        applyAvailability(request,actor,input);
        invalidate(request,"PENDING_AVAILABILITY","Một bên vừa cập nhật thời gian/địa điểm. Mọi đề xuất cũ đã được bỏ; cả hai cần xác nhận lại lịch mới.");
        notice(other(request,actor),id,"Thông tin xem xe đã thay đổi","Đối phương đã cập nhật lịch rảnh hoặc địa điểm. Hãy xem lại trước khi đề xuất lịch.");
        return detail(username,id);
    }
    @Transactional
    public Map<String,Object> proposeLocation(String username,UUID id,MeetingLocationInput input) {
        long actor=user(username);Map<String,Object> request=locked(username,id);active(request);
        if("CONFIRMED".equals(request.get("status")) || num(request,"revision")!=input.revision())
            throw conflict("Lịch đã thay đổi. Hãy tải lại trước khi đề xuất điểm gặp.");
        if(!input.isValidSelection())throw bad("Chọn một địa điểm đã có hoặc gửi một địa điểm mới.");
        long requestId=num(request,"id");
        String column=actor==num(request,"buyer_id")?"buyer_accepted":"seller_accepted";
        Map<String,Object> place;
        if(input.locationId()!=null) {
            place=one("select id,label,address from marketplace.meeting_locations where id=? and request_id=?",input.locationId(),requestId);
        } else {
            var location=input.location();
            Double lat=location.latitude(),lon=location.longitude();
            if(lat==null||lon==null||!Double.isFinite(lat)||!Double.isFinite(lon)||lat < -90||lat > 90||lon < -180||lon > 180)
                throw bad("Điểm gặp gợi ý cần có tọa độ hợp lệ.");
            String label=location.label().trim(),address=location.address().trim();
            if(label.isEmpty()||address.isEmpty())throw bad("Cần tên và địa chỉ điểm gặp.");
            String canonical=(label+"|"+address).toLowerCase(Locale.ROOT).replaceAll("\\s+"," ").trim();
            Integer count=jdbc.queryForObject("select count(*) from marketplace.meeting_locations where request_id=?",Integer.class,requestId);
            Boolean exists=jdbc.queryForObject("select exists(select 1 from marketplace.meeting_locations where request_id=? and canonical=?)",Boolean.class,requestId,canonical);
            if(count!=null&&count>=16&&!Boolean.TRUE.equals(exists))throw bad("Mỗi yêu cầu nhận tối đa 16 địa điểm.");
            Long locationId=jdbc.queryForObject("""
                insert into marketplace.meeting_locations(request_id,owner_id,label,address,canonical,latitude,longitude)
                values (?,?,?,?,?,?,?) on conflict(request_id,canonical) do update
                set latitude=coalesce(marketplace.meeting_locations.latitude,excluded.latitude),
                    longitude=coalesce(marketplace.meeting_locations.longitude,excluded.longitude) returning id
                """,Long.class,requestId,actor,label,address,canonical,lat,lon);
            place=Map.of("id",locationId,"label",label,"address",address);
        }
        jdbc.update("update marketplace.meeting_locations set "+column+"=(id=?) where request_id=?",place.get("id"),requestId);
        invalidate(request,"RENEGOTIATING","Một bên đã chọn điểm gặp. Cả hai cần đồng ý cùng địa điểm và xác nhận phương án cuối.");
        notice(other(request,actor),id,"Có đề xuất điểm gặp mới",place.get("label")+" · "+place.get("address")+". Hãy mở lịch xem xe để phản hồi.");
        return detail(username,id);
    }
    private void applyAvailability(Map<String,Object> request,long actor,AvailabilityInput input) {
        Instant now=Instant.now();
        if (input==null || !input.shareLocations()) throw bad("Cần đồng ý chia sẻ các địa điểm gặp bạn nhập với đối phương.");
        for (var slot:input.slots()) {
            Instant start=slot.startsAt().toInstant(),end=slot.endsAt().toInstant();
            if (!start.isAfter(now) || end.isAfter(now.plus(Duration.ofDays(60))) || end.isBefore(start.plusSeconds(num(request,"duration_minutes")*60))
                    || slot.startsAt().getSecond()!=0 || slot.endsAt().getSecond()!=0)
                throw bad("Khung rảnh phải bắt đầu ở tương lai, kết thúc sau giờ bắt đầu ít nhất bằng thời lượng xem xe và nằm trong 60 ngày tới.");
        }
        long requestId=num(request,"id");
        for (Long location:input.acceptedLocationIds()) {
            Integer count=jdbc.queryForObject("select count(*) from marketplace.meeting_locations where id=? and request_id=?",Integer.class,location,requestId);
            if (count==null || count==0) throw bad("Địa điểm không thuộc yêu cầu xem xe này.");
        }
        jdbc.update("delete from marketplace.user_availability where request_id=? and user_id=?",requestId,actor);
        for (var slot:input.slots()) jdbc.update("insert into marketplace.user_availability(request_id,user_id,starts_at,ends_at,preferred) values (?,?,?,?,?)",
            requestId,actor,slot.startsAt(),slot.endsAt(),slot.preferred());
        String column=actor==num(request,"buyer_id")?"buyer_accepted":"seller_accepted";
        jdbc.update("update marketplace.meeting_locations set "+column+"=false where request_id=?",requestId);
        for (var location:input.locations()) {
            String label=location.label().trim(),address=location.address().trim();
            if (label.isEmpty() || address.isEmpty()) throw bad("Cần nhập tên và địa chỉ điểm gặp.");
            Double latitude=location.latitude(),longitude=location.longitude();
            if ((latitude==null)!=(longitude==null) || latitude!=null && (!Double.isFinite(latitude)||!Double.isFinite(longitude)
                    ||latitude < -90||latitude > 90||longitude < -180||longitude > 180)) throw bad("Tọa độ điểm gặp không hợp lệ.");
            String canonical=(label+"|"+address).toLowerCase(Locale.ROOT).replaceAll("\\s+"," ").trim();
            Integer count=jdbc.queryForObject("select count(*) from marketplace.meeting_locations where request_id=?",Integer.class,requestId);
            Boolean exists=jdbc.queryForObject("select exists(select 1 from marketplace.meeting_locations where request_id=? and canonical=?)",Boolean.class,requestId,canonical);
            if (count!=null && count>=16 && !Boolean.TRUE.equals(exists)) throw bad("Mỗi yêu cầu nhận tối đa 16 địa điểm.");
            jdbc.update("insert into marketplace.meeting_locations(request_id,owner_id,label,address,canonical,latitude,longitude,"+column+") values (?,?,?,?,?,?,?,true) on conflict(request_id,canonical) do update set "+column+"=true,latitude=coalesce(marketplace.meeting_locations.latitude,excluded.latitude),longitude=coalesce(marketplace.meeting_locations.longitude,excluded.longitude)",
                requestId,actor,label,address,canonical,latitude,longitude);
        }
        for (Long location:input.acceptedLocationIds()) jdbc.update("update marketplace.meeting_locations set "+column+"=true where request_id=? and id=?",requestId,location);
        Integer accepted=jdbc.queryForObject("select count(*) from marketplace.meeting_locations where request_id=? and "+column,Integer.class,requestId);
        if (accepted==null || accepted==0) throw bad("Chọn ít nhất một địa điểm bạn chấp nhận hoặc thêm địa điểm mới.");
    }
    @Transactional(readOnly=true)
    public Context context(String username,UUID id) {
        long actor=user(username); Map<String,Object> r=one("select * from marketplace.viewing_requests where public_id=?",id);member(r,actor);active(r);
        return new Context(id,num(r,"revision"),(int)num(r,"round"),(int)num(r,"duration_minutes"),
            slots(num(r,"id"),num(r,"buyer_id")),slots(num(r,"id"),num(r,"seller_id")),
            jdbc.query("select id,label from marketplace.meeting_locations where request_id=? and buyer_accepted and seller_accepted order by id",
                (rs,n)->new Place(rs.getLong("id"),rs.getString("label")),r.get("id")),
            busy(num(r,"buyer_id"),num(r,"seller_id")),
            jdbc.query("""
                select p.starts_at,p.ends_at,p.location_id,v.reason
                from marketplace.appointment_proposals p join marketplace.proposal_responses v on v.proposal_id=p.id
                where p.request_id=? and v.decision='REJECT'
                """,(rs,n)->new Rejected(rs.getTimestamp(1).toInstant(),rs.getTimestamp(2).toInstant(),rs.getLong(3),rs.getString(4)),r.get("id")));
    }
    @Transactional
    public Map<String,Object> publish(String username,Context context,List<Candidate> candidates,boolean aiUsed,String message) {
        Map<String,Object> r=locked(username,context.requestId());active(r);
        if (Set.of("PROPOSED","CONFIRMED").contains(r.get("status"))) return detail(username,context.requestId());
        if (num(r,"revision")!=context.revision()) throw conflict("Thông tin lịch vừa thay đổi. Hãy tải lại để tạo đề xuất đúng.");
        if (candidates.isEmpty()) {
            invalidate(r,"RENEGOTIATING",message);
            return detail(username,context.requestId());
        }
        int round=Math.min(3,(int)num(r,"round")+1);
        List<Busy> latest=busy(num(r,"buyer_id"),num(r,"seller_id"));
        int added=0;
        for (Candidate c:candidates.stream().limit(ViewingPlanner.MAX_SUGGESTIONS).toList()) {
            if (!c.start().isAfter(Instant.now()) || latest.stream().anyMatch(b->ViewingPlanner.overlaps(c.start(),c.end(),b.start(),b.end()))) continue;
            String explanation=c.reasonIds().stream().map(ViewingPlanner.REASONS::get).filter(Objects::nonNull).collect(java.util.stream.Collectors.joining(" "));
            jdbc.update("insert into marketplace.appointment_proposals(public_id,request_id,location_id,starts_at,ends_at,round,ai_used,explanation,expires_at) values (?,?,?,?,?,?,?,?,?)",
                UUID.randomUUID(),r.get("id"),c.locationId(),Timestamp.from(c.start()),Timestamp.from(c.end()),round,aiUsed,explanation,Timestamp.from(proposalExpiry(c.start())));
            added++;
        }
        if (added==0) throw conflict("Các khung giờ vừa có lịch khác được xác nhận. Hãy tạo lại đề xuất.");
        jdbc.update("update marketplace.viewing_requests set status='PROPOSED',round=?,revision=revision+1,last_note=?,updated_at=now() where id=?",
            round,message,r.get("id"));
        noticeBoth(r,"Có đề xuất lịch xem xe mới","Mỗi người cần đồng ý cùng một phương án. Chưa có lịch nào được chốt tự động.");
        return detail(username,context.requestId());
    }
    @Transactional
    public Map<String,Object> publishNegotiation(String username,Context context,List<Candidate> times,boolean aiUsed,String reason,String message) {
        Map<String,Object> r=locked(username,context.requestId());active(r);
        if (Set.of("PROPOSED","CONFIRMED").contains(r.get("status"))) return detail(username,context.requestId());
        if (num(r,"revision")!=context.revision()) throw conflict("Lịch vừa thay đổi. Hãy phân tích lại.");
        Map<String,Object> suggestion=new LinkedHashMap<>();
        suggestion.put("keepTime",!times.isEmpty());
        suggestion.put("timeOptions",times.stream().limit(ViewingPlanner.MAX_SUGGESTIONS).map(c->Map.of("startsAt",c.start().toString(),"endsAt",c.end().toString())).toList());
        suggestion.put("location",null);
        if(times.size()==1 && context.buyer().size()==1 && context.seller().size()==1
            && context.buyer().get(0).start().equals(times.get(0).start()) && context.buyer().get(0).end().equals(times.get(0).end())
            && context.seller().get(0).start().equals(times.get(0).start()) && context.seller().get(0).end().equals(times.get(0).end()))
            suggestion.put("selectedTime",Map.of("startsAt",times.get(0).start().toString(),"endsAt",times.get(0).end().toString(),"requestedBy",user(username)));
        suggestion.put("action",reason.equals("LOCATION_NOT_AGREED")?"REQUEST_LOCATION_CONFIRMATION":reason.equals("WAITING_PARTICIPANT")?"REQUEST_SELLER_AVAILABILITY":"REQUEST_NEW_AVAILABILITY");
        Map<String,Object> result=Map.of("status","NEGOTIATION_REQUIRED","reason",reason,"suggestion",suggestion,"message",message,"aiUsed",aiUsed);
        invalidate(r,reason.equals("WAITING_PARTICIPANT")?"PENDING_AVAILABILITY":"RENEGOTIATING",message);
        try { jdbc.update("update marketplace.viewing_requests set negotiation=cast(? as jsonb) where id=?",json.writeValueAsString(result),r.get("id")); }
        catch (com.fasterxml.jackson.core.JsonProcessingException error) { throw new IllegalStateException(error); }
        return detail(username,context.requestId());
    }
    @Transactional
    public Map<String,Object> reopenForAdvice(String username,UUID id,NegotiationInput input) {
        Map<String,Object> r=locked(username,id);active(r);
        if("CONFIRMED".equals(r.get("status")))throw conflict("Hãy chọn Đổi lịch trước khi thương lượng buổi hẹn đã chốt.");
        invalidate(r,"RENEGOTIATING",input.strategy()==NegotiationStrategy.NEXT_MONTH
            ?"Một bên muốn cân nhắc lịch tháng sau. Các xác nhận ở phương án trước không áp dụng cho lịch mới."
            :"Một bên muốn cân nhắc lịch tuần tới. Các xác nhận ở phương án trước không áp dụng cho lịch mới.");
        notice(other(r,user(username)),id,"Đối phương muốn thương lượng thời gian khác","Hãy xem hướng đề nghị mới và cùng chọn lại phương án.");
        return detail(username,id);
    }
    @Transactional
    public Map<String,Object> publishAdjustments(String username,Context context,List<Adjustment> options,boolean aiUsed,String strategy,String note) {
        Map<String,Object> r=locked(username,context.requestId());active(r);
        if(Set.of("PROPOSED","CONFIRMED").contains(r.get("status")))return detail(username,context.requestId());
        if(num(r,"revision")!=context.revision())throw conflict("Lịch vừa thay đổi. Hãy phân tích lại.");
        String message=switch(strategy) {
            case "NEXT_MONTH" -> "Có thể cân nhắc các ngày cụ thể trong tháng sau dưới đây nếu hai bên chưa thể thu xếp sớm hơn. Đây là lời mời thương lượng, không phải lịch rảnh đã được cả hai xác nhận; cần kiểm tra xe vẫn còn bán khi đến ngày hẹn.";
            case "NEXT_WEEK" -> "Hai bên có thể thử các ngày trong tuần tới dưới đây. Mỗi người xem mình có thể sắp xếp được không; nếu phù hợp, cùng nhận giờ và thống nhất điểm gặp.";
            default -> "Hai lịch hiện tại chưa phù hợp nhau. Hãy cân nhắc giữ giờ của một bên để bên kia điều chỉnh, hoặc thử ngày khác. Nếu chưa thể thu xếp, có thể yêu cầu AI tư vấn tuần tới hay tháng sau.";
        };
        Map<String,Object> suggestion=new LinkedHashMap<>();
        suggestion.put("keepTime",false);suggestion.put("location",null);suggestion.put("action","REQUEST_TIME_ADJUSTMENT");
        suggestion.put("strategy",strategy);suggestion.put("requestNote",note);suggestion.put("requestedBy",user(username));
        suggestion.put("timeOptions",options.stream().limit(ViewingPlanner.MAX_SUGGESTIONS).map(a->{
            var option=adjustmentMap(a);
            option.put("explanation",a.buyerAvailable()&&!a.sellerAvailable()?"Giữ giờ người mua đã chọn. Người bán xem có thể sắp xếp giờ này không."
                :a.sellerAvailable()&&!a.buyerAvailable()?"Giữ giờ người bán đã chọn. Người mua xem có thể sắp xếp giờ này không."
                :a.buyerAvailable()&&a.sellerAvailable()?"Giờ này đã nằm trong lịch rảnh của cả hai; cần tiếp tục thống nhất địa điểm và xác nhận."
                :"Đề nghị một ngày khác để cả hai cân nhắc. Chưa có xác nhận về giờ rảnh của hai bên ở thời điểm này.");
            return option;
        }).toList());
        var result=Map.of("status","NEGOTIATION_REQUIRED","reason","TIME_ADJUSTMENT_REQUIRED","suggestion",suggestion,"message",message,"aiUsed",aiUsed);
        invalidate(r,"RENEGOTIATING",message);saveNegotiation(r,result);
        return detail(username,context.requestId());
    }
    private Map<String,Object> adjustmentMap(Adjustment a) {
        return new LinkedHashMap<>(Map.of("startsAt",a.start().toString(),"endsAt",a.end().toString(),"buyerAvailable",a.buyerAvailable(),"sellerAvailable",a.sellerAvailable(),
            "buyerShiftMinutes",a.buyerShiftMinutes(),"sellerShiftMinutes",a.sellerShiftMinutes()));
    }
    private void saveNegotiation(Map<String,Object> r,Map<String,Object> result) {
        try { jdbc.update("update marketplace.viewing_requests set negotiation=cast(? as jsonb) where id=?",json.writeValueAsString(result),r.get("id")); }
        catch(com.fasterxml.jackson.core.JsonProcessingException error){throw new IllegalStateException(error);}
    }
    @Transactional
    @SuppressWarnings("unchecked")
    public Map<String,Object> acceptAdjustment(String username,UUID id,AdjustmentInput input) {
        long actor=user(username);Map<String,Object> r=locked(username,id);active(r);
        if("CONFIRMED".equals(r.get("status"))||num(r,"revision")!=input.revision())throw conflict("Phương án đã thay đổi. Hãy xem lại giờ mới.");
        Map<String,Object> negotiation;
        try { negotiation=json.readValue(Objects.toString(r.get("negotiation"),"{}"),Map.class); }
        catch(Exception error){throw bad("Không tìm thấy phương án thương lượng.");}
        if(!Set.of("TIME_ADJUSTMENT_REQUIRED","LOCATION_NOT_AGREED").contains(Objects.toString(negotiation.get("reason"),"")))
            throw conflict("Không còn phương án chọn giờ. Hãy tải lại lịch đề xuất.");
        var suggestion=(Map<String,Object>)negotiation.get("suggestion");
        var options=(List<Map<String,Object>>)suggestion.get("timeOptions");
        Instant start=input.startsAt().toInstant(),end=input.endsAt().toInstant();
        if(options.stream().noneMatch(o->start.equals(Instant.parse(o.get("startsAt").toString()))&&end.equals(Instant.parse(o.get("endsAt").toString()))))
            throw bad("Chỉ chọn giờ có trong phương án thương lượng hiện tại.");
        if(!start.isAfter(Instant.now())||end.isAfter(Instant.now().plus(Duration.ofDays(60)))
                ||Duration.between(start,end).toMinutes()!=num(r,"duration_minutes"))
            throw conflict("Khung giờ không còn hợp lệ.");
        if(busy(num(r,"buyer_id"),num(r,"seller_id")).stream().anyMatch(b->ViewingPlanner.overlaps(start,end,b.start(),b.end())))
            throw conflict("Một bên vừa có lịch khác. Hãy tìm giờ thay thế.");
        if(!ViewingPlanner.available(slots(num(r,"id"),actor),start,end)) {
            jdbc.update("delete from marketplace.user_availability where request_id=? and user_id=? and ends_at<=now()",r.get("id"),actor);
            Integer count=jdbc.queryForObject("select count(*) from marketplace.user_availability where request_id=? and user_id=?",Integer.class,r.get("id"),actor);
            if(count!=null&&count>=12)throw bad("Bạn đã có 12 khung rảnh. Hãy bỏ bớt khung cũ trước.");
            jdbc.update("insert into marketplace.user_availability(request_id,user_id,starts_at,ends_at,preferred) values (?,?,?,?,true)",r.get("id"),actor,Timestamp.from(start),Timestamp.from(end));
        }
        for(var option:options) {
            Instant at=Instant.parse(option.get("startsAt").toString()),finish=Instant.parse(option.get("endsAt").toString());
            option.put("buyerAvailable",ViewingPlanner.available(slots(num(r,"id"),num(r,"buyer_id")),at,finish));
            option.put("sellerAvailable",ViewingPlanner.available(slots(num(r,"id"),num(r,"seller_id")),at,finish));
        }
        suggestion.put("selectedTime",Map.of("startsAt",start.toString(),"endsAt",end.toString(),"requestedBy",actor));
        invalidate(r,"RENEGOTIATING","Một bên đã đề nghị giờ cụ thể. Đối phương cần đồng ý sắp xếp giờ; sau đó cả hai xác nhận phương án cuối.");
        saveNegotiation(r,negotiation);
        notice(other(r,actor),id,"Đối phương đề nghị giờ xem xe mới","Mở lịch để xem giờ cụ thể và chọn Tôi có thể sắp xếp giờ này nếu phù hợp.");
        return detail(username,id);
    }
    public record ResponseResult(UUID requestId,boolean suggestAgain) {}
    @Transactional
    public ResponseResult respond(String username,UUID proposalId,ResponseInput input) {
        long actor=user(username);
        Map<String,Object> p=one("select * from marketplace.appointment_proposals where public_id=?",proposalId);
        UUID requestId=jdbc.queryForObject("select public_id from marketplace.viewing_requests where id=?",UUID.class,p.get("request_id"));
        Map<String,Object> r=locked(username,requestId);active(r);
        p=one("select * from marketplace.appointment_proposals where public_id=?",proposalId);
        if ("CONFIRMED".equals(p.get("status")) && input.decision()==Decision.ACCEPT) return new ResponseResult(requestId,false);
        if (!"PENDING".equals(p.get("status")) || !"PROPOSED".equals(r.get("status"))) throw conflict("Phương án này đã thay đổi. Hãy tải lại lịch mới.");
        if (!instant(p,"expires_at").isAfter(Instant.now())) throw conflict("Đã hết thời hạn phản hồi phương án. Hãy cập nhật lịch và tạo đề xuất mới.");
        if (!instant(p,"starts_at").isAfter(Instant.now())) throw conflict("Giờ hẹn đã qua, cần chọn lịch khác.");
        if (input.decision()==Decision.REJECT) {
            if (input.reason()==null || input.reason()==Reason.OTHER && clean(input.note())==null) throw bad("Hãy chọn lý do từ chối; lý do khác cần ghi rõ.");
            jdbc.update("insert into marketplace.proposal_responses(proposal_id,user_id,decision,reason,note) values (?,?,'REJECT',?,?) on conflict(proposal_id,user_id) do update set decision='REJECT',reason=excluded.reason,note=excluded.note,created_at=now()",
                p.get("id"),actor,input.reason().name(),clean(input.note()));
            jdbc.update("update marketplace.appointment_proposals set status='REJECTED' where id=?",p.get("id"));
            if (Set.of(Reason.LOCATION,Reason.TOO_FAR,Reason.BOTH).contains(input.reason())) {
                String column=actor==num(r,"buyer_id")?"buyer_accepted":"seller_accepted";
                jdbc.update("update marketplace.meeting_locations set "+column+"=false where id=?",p.get("location_id"));
            }
            String state=input.reason()==Reason.STOP?"CANCELLED":"RENEGOTIATING";
            invalidate(r,state,input.reason()==Reason.STOP?"Một bên không muốn tiếp tục yêu cầu xem xe.":"Một bên chưa đồng ý lịch. Hệ thống sẽ loại phương án không phù hợp và yêu cầu cả hai xác nhận lại.");
            noticeBoth(r,input.reason()==Reason.STOP?"Yêu cầu xem xe đã hủy":"Cần thương lượng lại lịch xem xe","Có phản hồi từ chối. Sự đồng ý ở vòng trước không áp dụng cho phương án mới.");
            return new ResponseResult(requestId,!"CANCELLED".equals(state));
        }
        long buyer=num(r,"buyer_id"),seller=num(r,"seller_id");
        for (long id:java.util.stream.LongStream.of(buyer,seller).sorted().toArray())
            jdbc.queryForObject("select id from ebike_auth.users where id=? for update",Long.class,id);
        Map<String,Object> listing=one("select status from marketplace.vehicle_listings where id=? for update",r.get("listing_id"));
        if (!"PUBLISHED".equals(listing.get("status"))) throw conflict("Xe không còn nhận lịch xem. Hãy liên hệ người bán.");
        Map<String,Object> place=one("select buyer_accepted,seller_accepted from marketplace.meeting_locations where id=? and request_id=?",p.get("location_id"),r.get("id"));
        if (!Boolean.TRUE.equals(place.get("buyer_accepted")) || !Boolean.TRUE.equals(place.get("seller_accepted"))) throw conflict("Địa điểm chưa được cả hai chấp nhận.");
        Instant start=instant(p,"starts_at"),end=instant(p,"ends_at");
        if (!ViewingPlanner.available(slots(num(r,"id"),buyer),start,end) || !ViewingPlanner.available(slots(num(r,"id"),seller),start,end))
            throw conflict("Khung giờ không còn nằm trong lịch rảnh của cả hai.");
        if (busy(buyer,seller).stream().anyMatch(b->ViewingPlanner.overlaps(start,end,b.start(),b.end())))
            throw conflict("Một bên vừa xác nhận lịch khác trong khung giờ này. Hãy chọn phương án khác.");
        jdbc.update("insert into marketplace.proposal_responses(proposal_id,user_id,decision) values (?,?,'ACCEPT') on conflict(proposal_id,user_id) do nothing",p.get("id"),actor);
        Integer accepted=jdbc.queryForObject("select count(*) from marketplace.proposal_responses where proposal_id=? and decision='ACCEPT'",Integer.class,p.get("id"));
        if (accepted!=null && accepted==2) {
            jdbc.update("insert into marketplace.viewing_appointments(public_id,request_id,proposal_id,buyer_id,seller_id,starts_at,ends_at) values (?,?,?,?,?,?,?)",
                UUID.randomUUID(),r.get("id"),p.get("id"),buyer,seller,Timestamp.from(start),Timestamp.from(end));
            jdbc.update("update marketplace.appointment_proposals set status=case when id=? then 'CONFIRMED' else 'SUPERSEDED' end where request_id=? and status='PENDING'",p.get("id"),r.get("id"));
            jdbc.update("update marketplace.viewing_requests set status='CONFIRMED',revision=revision+1,last_note='Cả hai đã xác nhận cùng một lịch hẹn.',updated_at=now() where id=?",r.get("id"));
            noticeBoth(r,"Lịch xem xe đã được xác nhận","Cả hai đã đồng ý thời gian và địa điểm. Bạn có thể xem chi tiết, tải lịch hoặc yêu cầu đổi lịch.");
        } else {
            jdbc.update("update marketplace.viewing_requests set revision=revision+1,updated_at=now() where id=?",r.get("id"));
            notice(other(r,actor),requestId,"Đối phương đã đồng ý một phương án","Hãy xem phương án và xác nhận nếu bạn đồng ý. Lịch chỉ được chốt khi cả hai cùng đồng ý.");
        }
        return new ResponseResult(requestId,false);
    }
    @Transactional
    public Map<String,Object> manual(String username,UUID id,ManualInput input) {
        Map<String,Object> r=locked(username,id);active(r);
        if ("CONFIRMED".equals(r.get("status"))) throw conflict("Hãy chọn Đổi lịch trước khi gửi phương án mới.");
        Instant start=input.startsAt().toInstant(),end=start.plusSeconds(num(r,"duration_minutes")*60);
        if (!start.isAfter(Instant.now())
                || !ViewingPlanner.available(slots(num(r,"id"),num(r,"buyer_id")),start,end)
                || !ViewingPlanner.available(slots(num(r,"id"),num(r,"seller_id")),start,end)) throw bad("Giờ đề xuất phải nằm trong lịch rảnh của cả hai và đủ thời lượng xem xe.");
        var location=one("select * from marketplace.meeting_locations where id=? and request_id=?",input.locationId(),r.get("id"));
        if (!Boolean.TRUE.equals(location.get("buyer_accepted")) || !Boolean.TRUE.equals(location.get("seller_accepted"))) throw bad("Chọn địa điểm cả hai đã chấp nhận.");
        if (busy(num(r,"buyer_id"),num(r,"seller_id")).stream().anyMatch(b->ViewingPlanner.overlaps(start,end,b.start(),b.end()))) throw conflict("Khung giờ này đã trùng lịch được xác nhận.");
        invalidate(r,"PROPOSED","Đây là đề xuất thủ công. Cả hai vẫn phải xác nhận lại.");
        jdbc.update("insert into marketplace.appointment_proposals(public_id,request_id,location_id,starts_at,ends_at,round,manual,explanation,expires_at) values (?,?,?,?,?,?,true,?,?)",
            UUID.randomUUID(),r.get("id"),input.locationId(),Timestamp.from(start),Timestamp.from(end),r.get("round"),"Hai bên đang chủ động thương lượng khung giờ và địa điểm đã cùng chấp nhận.",Timestamp.from(proposalExpiry(start)));
        noticeBoth(r,"Có đề xuất lịch thủ công","Hãy kiểm tra thời gian và địa điểm, sau đó mỗi bên xác nhận phương án mới.");
        return detail(username,id);
    }
    @Transactional
    public Map<String,Object> outcome(String username,UUID id,OutcomeInput input) {
        long actor=user(username);
        Map<String,Object> r=locked(username,id);
        if (input.outcome().name().equals(r.get("status"))) return detail(username,id);
        if (!"CONFIRMED".equals(r.get("status"))) throw conflict("Chỉ ghi nhận kết quả cho buổi hẹn đã được chốt và chưa có kết quả.");
        Map<String,Object> appointment=one("select * from marketplace.viewing_appointments where request_id=? and status='CONFIRMED' for update",r.get("id"));
        if (instant(appointment,"ends_at").isAfter(Instant.now())) throw conflict("Chỉ cập nhật kết quả sau giờ kết thúc buổi hẹn.");
        if (input.outcome()==Outcome.NO_SHOW && clean(input.note())==null) throw bad("Hãy ghi lý do buổi hẹn không diễn ra.");
        String state=input.outcome().name();
        jdbc.update("update marketplace.viewing_appointments set status=? where id=?",state,appointment.get("id"));
        jdbc.update("update marketplace.viewing_requests set status=?,outcome_by=?,outcome_note=?,revision=revision+1,updated_at=now(),last_note='Một bên đã cập nhật kết quả buổi hẹn.' where id=?",state,actor,clean(input.note()),r.get("id"));
        notice(other(r,actor),id,"COMPLETED".equals(state)?"Buổi xem xe đã được đánh dấu hoàn thành":"Buổi xem xe được báo không diễn ra",
            "Đối phương đã cập nhật kết quả. Hãy mở lịch hẹn để xem ghi chú.");
        return detail(username,id);
    }
    @Transactional
    public Map<String,Object> change(String username,UUID id,String note,boolean cancel) {
        Map<String,Object> r=locked(username,id);active(r);
        if (clean(note)==null) throw bad("Hãy nhập lý do "+(cancel?"hủy":"đổi")+" lịch.");
        jdbc.update("update marketplace.viewing_appointments set status='CANCELLED' where request_id=? and status='CONFIRMED'",r.get("id"));
        jdbc.update("update marketplace.appointment_proposals set status='SUPERSEDED' where request_id=? and status='CONFIRMED'",r.get("id"));
        invalidate(r,cancel?"CANCELLED":"RENEGOTIATING",note);
        noticeBoth(r,cancel?"Lịch xem xe đã hủy":"Có yêu cầu đổi lịch",note+" Cả hai cần thống nhất lại nếu tiếp tục.");
        return detail(username,id);
    }
    @Transactional
    public Map<String,Object> conversation(String username,UUID id,MarketplaceConversationService conversations) {
        Map<String,Object> r=locked(username,id);
        String buyer=jdbc.queryForObject("select username from ebike_auth.users where id=?",String.class,r.get("buyer_id"));
        UUID listing=jdbc.queryForObject("select public_id from marketplace.vehicle_listings where id=?",UUID.class,r.get("listing_id"));
        return conversations.open(buyer,listing);
    }
    private void invalidate(Map<String,Object> r,String status,String note) {
        jdbc.update("update marketplace.appointment_proposals set status='SUPERSEDED' where request_id=? and status='PENDING'",r.get("id"));
        jdbc.update("update marketplace.viewing_requests set status=?,revision=revision+1,last_note=?,negotiation=null,updated_at=now() where id=?",status,note,r.get("id"));
    }
    private Map<String,Object> locked(String username,UUID id) {
        Map<String,Object> row=one("select * from marketplace.viewing_requests where public_id=? for update",id);
        member(row,user(username));return row;
    }
    private void member(Map<String,Object> r,long actor) {
        if (actor!=num(r,"buyer_id") && actor!=num(r,"seller_id")) throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Chỉ người mua và người bán của yêu cầu này được truy cập.");
    }
    private void active(Map<String,Object> r) {
        String listingStatus=jdbc.queryForObject("select status from marketplace.vehicle_listings where id=?",String.class,r.get("listing_id"));
        if (!"PUBLISHED".equals(listingStatus)
                && !("RESERVED".equals(listingStatus) && exchangeViewing(num(r,"listing_id"),num(r,"buyer_id"),num(r,"seller_id"))))
            throw conflict("Tin đăng không còn hiệu lực; không thể tiếp tục đặt lịch xem xe.");
        if (CLOSED.contains(r.get("status")) || !instant(r,"expires_at").isAfter(Instant.now())) throw conflict("Yêu cầu này đã kết thúc hoặc hết hạn.");
    }
    private boolean exchangeViewing(long listing,long buyer,long seller) {
        Boolean allowed=jdbc.queryForObject("""
            select exists(select 1 from marketplace.transactions t
              where t.exchange_listing_id is not null
                and (t.listing_id=? or t.exchange_listing_id=?)
                and t.status not in ('COMPLETED','CANCELLED','REFUNDED','DISPUTED')
                and ((t.buyer_id=? and t.seller_id=?) or (t.buyer_id=? and t.seller_id=?))
              union all
              select 1 from marketplace.exchange_transactions e
              where ? in (e.offered_listing_id, e.requested_listing_id)
                and e.status not in ('COMPLETED','CANCELLED','DISPUTED')
                and ? in (e.initiator_id, e.recipient_id)
                and ? in (e.initiator_id, e.recipient_id))
            """,Boolean.class,listing,listing,buyer,seller,seller,buyer,listing,buyer,seller);
        return Boolean.TRUE.equals(allowed);
    }
    private List<Slot> slots(long request,long actor) {
        return jdbc.query("select starts_at,ends_at,preferred from marketplace.user_availability where request_id=? and user_id=? order by starts_at",
            (rs,n)->new Slot(rs.getTimestamp(1).toInstant(),rs.getTimestamp(2).toInstant(),rs.getBoolean(3)),request,actor);
    }
    private List<Busy> busy(long buyer,long seller) {
        return jdbc.query("""
            select starts_at, ends_at from marketplace.viewing_appointments
            where status = 'CONFIRMED' and (buyer_id in (?,?) or seller_id in (?,?))
            union all
            select scheduled_at, scheduled_at + interval '1 hour' from marketplace.appointments
            where status = 'CONFIRMED' and (buyer_id in (?,?) or seller_id in (?,?))
            """, (rs,n)->new Busy(rs.getTimestamp(1).toInstant(),rs.getTimestamp(2).toInstant()),
                buyer,seller,buyer,seller,buyer,seller,buyer,seller);
    }
    public void notice(long recipient,UUID request,String title,String message) {
        jdbc.update("insert into ebike_user.notifications(user_id,type,title,message,target_url,created_at) values (?,'APPOINTMENT',?,?,?,now() at time zone 'UTC')",
            recipient,title,message,"/viewings?request="+request);
        if (TransactionSynchronizationManager.isSynchronizationActive()) TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCommit() { stream.sendUnreadCount(recipient); }
        });
    }
    public void noticeBoth(Map<String,Object> r,String title,String message) {
        UUID id=(UUID)r.get("public_id");
        notice(num(r,"buyer_id"),id,title,message);notice(num(r,"seller_id"),id,title,message);
    }
    private long other(Map<String,Object> r,long actor) { return actor==num(r,"buyer_id")?num(r,"seller_id"):num(r,"buyer_id"); }
    private Map<String,Object> one(String sql,Object...args) {
        List<Map<String,Object>> rows=jdbc.queryForList(sql,args);
        if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Không tìm thấy yêu cầu hoặc tin đăng.");
        return new LinkedHashMap<>(rows.get(0));
    }
    public static long num(Map<String,Object> row,String key) { return ((Number)row.get(key)).longValue(); }
    public static Instant instant(Map<String,Object> row,String key) {
        Object value=row.get(key);
        return value instanceof OffsetDateTime time?time.toInstant():value instanceof Timestamp time?time.toInstant():(Instant)value;
    }
    private static String clean(String value) { return value==null||value.isBlank()?null:value.trim(); }
    private static ResponseStatusException bad(String message) { return new ResponseStatusException(HttpStatus.BAD_REQUEST,message); }
    private static ResponseStatusException conflict(String message) { return new ResponseStatusException(HttpStatus.CONFLICT,message); }
}
