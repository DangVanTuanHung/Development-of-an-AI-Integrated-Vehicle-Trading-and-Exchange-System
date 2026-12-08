package com.ebike.notificationModule.service;

import com.ebike.notificationModule.dto.response.NotificationPageResponse;
import com.ebike.notificationModule.dto.response.NotificationResponse;
import com.ebike.notificationModule.dto.response.UnreadNotificationCountResponse;
import java.util.List;
import org.springframework.security.core.Authentication;

public interface NotificationService {

    List<NotificationResponse> getNotifications(Authentication authentication);

    NotificationPageResponse history(Authentication authentication, Long beforeId, int limit, boolean unreadOnly);

    UnreadNotificationCountResponse getUnreadCount(Authentication authentication);

    NotificationResponse markAsRead(Long id, Authentication authentication);

    List<NotificationResponse> markAllAsRead(Authentication authentication);

    Long getCurrentUserId(Authentication authentication);
}
