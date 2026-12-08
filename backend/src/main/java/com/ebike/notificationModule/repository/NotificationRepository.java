package com.ebike.notificationModule.repository;

import com.ebike.notificationModule.entity.Notification;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface NotificationRepository extends JpaRepository<Notification, Long> {

    List<Notification> findByUserIdOrderByCreatedAtDesc(Long userId);

    @Query("""
        select n from Notification n
        where n.user.id = :userId and n.id < :beforeId and (:unreadOnly = false or n.readAt is null)
        order by n.id desc
        """)
    List<Notification> findHistory(
        @Param("userId") Long userId, @Param("beforeId") Long beforeId,
        @Param("unreadOnly") boolean unreadOnly, Pageable limit
    );

    long countByUserIdAndReadAtIsNull(Long userId);

    Optional<Notification> findByIdAndUserId(Long id, Long userId);

    List<Notification> findByUserIdAndReadAtIsNull(Long userId);
}
