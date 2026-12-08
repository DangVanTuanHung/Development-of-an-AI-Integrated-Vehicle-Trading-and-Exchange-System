package com.ebike.marketplaceModule.service;

import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Configuration
@EnableScheduling
class ViewingSchedulingConfiguration {}

@Service
public class ViewingMaintenance {
    private final JdbcTemplate jdbc;
    private final ViewingStore store;
    public ViewingMaintenance(JdbcTemplate jdbc,ViewingStore store){this.jdbc=jdbc;this.store=store;}
    @Scheduled(fixedDelayString="${app.viewings.maintenance-delay-ms:60000}",initialDelay=15000)
    @Transactional
    public void tick() {
        // A proposal timeout invalidates the whole version, including previous approvals.
        var timedOut=jdbc.queryForList("""
            select r.* from marketplace.viewing_requests r where r.status='PROPOSED'
            and exists(select 1 from marketplace.appointment_proposals p where p.request_id=r.id and p.status='PENDING' and p.expires_at<=now())
            order by r.id limit 100 for update of r skip locked
            """);
        for(var r:timedOut) {
            jdbc.update("update marketplace.appointment_proposals set status='SUPERSEDED' where request_id=? and status='PENDING'",r.get("id"));
            jdbc.update("update marketplace.viewing_requests set status='RENEGOTIATING',revision=revision+1,negotiation=null,last_note='Đề xuất đã hết thời hạn phản hồi. Hãy cập nhật giờ rảnh và tạo phương án mới; xác nhận cũ không còn hiệu lực.',updated_at=now() where id=?",r.get("id"));
            store.noticeBoth(r,"Đề xuất lịch hẹn đã hết hạn","Hai bên cần thống nhất và xác nhận phương án mới.");
        }
        var expired=jdbc.queryForList("""
            select r.* from marketplace.viewing_requests r join marketplace.vehicle_listings l on l.id=r.listing_id
            where r.status not in ('CANCELLED','EXPIRED','COMPLETED','NO_SHOW') and (
              r.expires_at<=now() or (l.status <> 'PUBLISHED' and not (
                l.status = 'RESERVED' and exists (
                  select 1 from marketplace.transactions t
                  where t.exchange_listing_id is not null
                    and r.listing_id in (t.listing_id, t.exchange_listing_id)
                    and t.status not in ('COMPLETED','CANCELLED','REFUNDED','DISPUTED')
                    and ((t.buyer_id = r.buyer_id and t.seller_id = r.seller_id)
                      or (t.buyer_id = r.seller_id and t.seller_id = r.buyer_id))
                  union all
                  select 1 from marketplace.exchange_transactions e
                  where r.listing_id in (e.offered_listing_id, e.requested_listing_id)
                    and e.status not in ('COMPLETED','CANCELLED','DISPUTED')
                    and r.buyer_id in (e.initiator_id, e.recipient_id)
                    and r.seller_id in (e.initiator_id, e.recipient_id)
                )))
              or (r.status='PROPOSED' and not exists(select 1 from marketplace.appointment_proposals p
                where p.request_id=r.id and p.status='PENDING' and p.starts_at>now())))
            order by r.id limit 100 for update of r skip locked
            """);
        for(var r:expired) {
            jdbc.update("update marketplace.viewing_requests set status='EXPIRED',revision=revision+1,updated_at=now(),last_note='Yêu cầu đã hết hạn hoặc xe không còn nhận lịch xem.' where id=?",r.get("id"));
            jdbc.update("update marketplace.appointment_proposals set status='SUPERSEDED' where request_id=? and status='PENDING'",r.get("id"));
            jdbc.update("update marketplace.viewing_appointments set status='CANCELLED' where request_id=? and status='CONFIRMED'",r.get("id"));
            store.noticeBoth(r,"Yêu cầu xem xe không còn hiệu lực","Yêu cầu đã hết hạn hoặc tin xe không còn nhận lịch. Hãy xem trạng thái trước khi di chuyển.");
        }
        var appointments=jdbc.queryForList("""
            select a.*,r.public_id as request_public_id from marketplace.viewing_appointments a
            join marketplace.viewing_requests r on r.id=a.request_id
            where a.status='CONFIRMED' and r.status='CONFIRMED' and a.starts_at>now()
              and a.starts_at<=now()+interval '24 hours'
            order by a.id limit 100 for update of a skip locked
            """);
        Instant now=Instant.now();
        for(var appointment:appointments) {
            Instant start=ViewingStore.instant(appointment,"starts_at");
            String kind=start.isAfter(now.plus(Duration.ofHours(1)))?"24H":"1H";
            int inserted=jdbc.update("insert into marketplace.viewing_reminders(appointment_id,kind) values (?,?) on conflict do nothing",appointment.get("id"),kind);
            if("1H".equals(kind)) jdbc.update("insert into marketplace.viewing_reminders(appointment_id,kind) values (?,'24H') on conflict do nothing",appointment.get("id"));
            if(inserted==0) continue;
            String when=DateTimeFormatter.ofPattern("HH:mm dd/MM/yyyy").withZone(ZoneId.of("Asia/Ho_Chi_Minh")).format(start);
            String message="Bạn có lịch xem xe lúc "+when+" (giờ Việt Nam). Hãy kiểm tra địa điểm đã thống nhất trước khi di chuyển.";
            UUID request=(UUID)appointment.get("request_public_id");
            store.notice(ViewingStore.num(appointment,"buyer_id"),request,"1H".equals(kind)?"Lịch xem xe sắp bắt đầu":"Nhắc lịch xem xe trong 24 giờ",message);
            store.notice(ViewingStore.num(appointment,"seller_id"),request,"1H".equals(kind)?"Lịch xem xe sắp bắt đầu":"Nhắc lịch xem xe trong 24 giờ",message);
        }
    }
}
