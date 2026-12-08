package com.ebike.notificationModule.service.impl;

import com.ebike.authModule.entity.User;
import com.ebike.authModule.repository.UserRepository;
import com.ebike.notificationModule.dto.response.NotificationPageResponse;
import com.ebike.notificationModule.dto.response.NotificationResponse;
import com.ebike.notificationModule.dto.response.UnreadNotificationCountResponse;
import com.ebike.notificationModule.entity.Notification;
import com.ebike.notificationModule.repository.NotificationRepository;
import com.ebike.notificationModule.service.NotificationService;
import com.ebike.notificationModule.service.NotificationStreamService;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;

@Service
public class NotificationServiceImpl implements NotificationService {

    private final NotificationRepository notificationRepository;
    private final UserRepository userRepository;
    private final NotificationStreamService notificationStreamService;

    public NotificationServiceImpl(
        NotificationRepository notificationRepository,
        UserRepository userRepository,
        NotificationStreamService notificationStreamService
    ) {
        this.notificationRepository = notificationRepository;
        this.userRepository = userRepository;
        this.notificationStreamService = notificationStreamService;
    }

    @Override
    @Transactional(readOnly = true)
    public List<NotificationResponse> getNotifications(Authentication authentication) {
        User user = getAuthenticatedUser(authentication);
        return notificationRepository.findByUserIdOrderByCreatedAtDesc(user.getId()).stream()
            .map(this::toResponse)
            .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public NotificationPageResponse history(Authentication authentication, Long beforeId, int limit, boolean unreadOnly) {
        if (limit < 1 || limit > 50 || beforeId != null && beforeId <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Bộ lọc trang thông báo không hợp lệ");
        }
        Long userId = getCurrentUserId(authentication);
        List<Notification> notifications = notificationRepository.findHistory(
            userId, beforeId == null ? Long.MAX_VALUE : beforeId, unreadOnly, PageRequest.of(0, limit + 1));
        List<NotificationResponse> items = notifications.stream().limit(limit).map(this::toResponse).toList();
        Long next = notifications.size() > limit ? notifications.get(limit - 1).getId() : null;
        return new NotificationPageResponse(items, next, notificationRepository.countByUserIdAndReadAtIsNull(userId));
    }

    @Override
    @Transactional(readOnly = true)
    public UnreadNotificationCountResponse getUnreadCount(Authentication authentication) {
        User user = getAuthenticatedUser(authentication);
        return new UnreadNotificationCountResponse(notificationRepository.countByUserIdAndReadAtIsNull(user.getId()));
    }

    @Override
    @Transactional
    public NotificationResponse markAsRead(Long id, Authentication authentication) {
        User user = getAuthenticatedUser(authentication);
        Notification notification = notificationRepository.findByIdAndUserId(id, user.getId())
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Notification not found"));
        if (notification.getReadAt() == null) {
            notification.setReadAt(utcNow());
        }
        NotificationResponse response = toResponse(notificationRepository.save(notification));
        sendUnreadCountAfterCommit(user.getId());
        return response;
    }

    @Override
    @Transactional
    public List<NotificationResponse> markAllAsRead(Authentication authentication) {
        User user = getAuthenticatedUser(authentication);
        LocalDateTime now = utcNow();
        List<Notification> notifications = notificationRepository.findByUserIdAndReadAtIsNull(user.getId());
        notifications.forEach(notification -> notification.setReadAt(now));
        List<NotificationResponse> responses = notificationRepository.saveAll(notifications).stream()
            .map(this::toResponse)
            .toList();
        sendUnreadCountAfterCommit(user.getId());
        return responses;
    }

    @Override
    public Long getCurrentUserId(Authentication authentication) {
        return getAuthenticatedUser(authentication).getId();
    }

    private User getAuthenticatedUser(Authentication authentication) {
        if (authentication == null || authentication.getName() == null || authentication.getName().isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication is required");
        }
        return userRepository.findByUsername(authentication.getName())
            .or(() -> userRepository.findByEmail(authentication.getName()))
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authenticated user not found"));
    }

    private void sendUnreadCountAfterCommit(Long userId) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            notificationStreamService.sendUnreadCount(userId);
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                notificationStreamService.sendUnreadCount(userId);
            }
        });
    }

    private static LocalDateTime utcNow() {
        return LocalDateTime.now(java.time.ZoneOffset.UTC).truncatedTo(java.time.temporal.ChronoUnit.MICROS);
    }

    private NotificationResponse toResponse(Notification notification) {
        return new NotificationResponse(
            notification.getId(),
            notification.getType().name(),
            notification.getTitle(),
            notification.getMessage(),
            notification.getTargetUrl(),
            notification.getOrderId(),
            notification.getPaymentId(),
            notification.getReadAt() != null,
            notification.getReadAt()==null?null:notification.getReadAt().atOffset(java.time.ZoneOffset.UTC),
            notification.getCreatedAt().atOffset(java.time.ZoneOffset.UTC)
        );
    }
}
