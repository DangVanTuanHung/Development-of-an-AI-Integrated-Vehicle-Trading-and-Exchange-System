package com.ebike.notificationModule.dto.response;

import java.util.List;

public record NotificationPageResponse(List<NotificationResponse> items, Long nextBeforeId, long unreadCount) {}
