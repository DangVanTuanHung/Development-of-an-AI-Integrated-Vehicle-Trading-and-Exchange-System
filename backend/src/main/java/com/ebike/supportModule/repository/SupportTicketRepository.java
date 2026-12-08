package com.ebike.supportModule.repository;
import com.ebike.supportModule.entity.SupportTicket;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
public interface SupportTicketRepository extends JpaRepository<SupportTicket, Long> {
    @Query("""
        select t from SupportTicket t
        where (:status = '' or t.status = :status)
          and (:priority = '' or t.priority = :priority)
          and (:search = '' or locate(:search, lower(concat(t.ticketCode, ' ', t.requesterName, ' ', t.requesterEmail, ' ', t.subject))) > 0)
        order by t.createdAt desc, t.id desc
        """)
    List<SupportTicket> findQueue(@Param("status") String status, @Param("priority") String priority, @Param("search") String search);
    List<SupportTicket> findByUserIdOrderByCreatedAtDesc(Long userId);
}
