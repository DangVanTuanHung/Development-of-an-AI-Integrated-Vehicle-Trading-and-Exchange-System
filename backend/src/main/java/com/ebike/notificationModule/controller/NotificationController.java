package com.ebike.notificationModule.controller;

import com.ebike.notificationModule.dto.response.NotificationPageResponse;
import com.ebike.notificationModule.dto.response.NotificationResponse;
import com.ebike.notificationModule.dto.response.UnreadNotificationCountResponse;
import com.ebike.notificationModule.service.NotificationService;
import com.ebike.notificationModule.service.NotificationStreamService;
import java.util.List;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@RestController
@RequestMapping("/notifications")
public class NotificationController {

    private final NotificationService notificationService;
    private final NotificationStreamService notificationStreamService;

    public NotificationController(NotificationService notificationService, NotificationStreamService notificationStreamService) {
        this.notificationService = notificationService;
        this.notificationStreamService = notificationStreamService;
    }

    @GetMapping
    public List<NotificationResponse> getNotifications(Authentication authentication) {
        return notificationService.getNotifications(authentication);
    }

    @GetMapping("/page")
    public ResponseEntity<NotificationPageResponse> history(
        Authentication authentication,
        @RequestParam(required = false) Long beforeId,
        @RequestParam(defaultValue = "20") int limit,
        @RequestParam(defaultValue = "false") boolean unread
    ) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
            .body(notificationService.history(authentication, beforeId, limit, unread));
    }

    @GetMapping("/stream")
    public SseEmitter stream(Authentication authentication) {
        return notificationStreamService.subscribe(notificationService.getCurrentUserId(authentication));
    }

    @GetMapping("/unread-count")
    public UnreadNotificationCountResponse getUnreadCount(Authentication authentication) {
        return notificationService.getUnreadCount(authentication);
    }

    @PatchMapping("/{id}/read")
    public NotificationResponse markAsRead(@PathVariable Long id, Authentication authentication) {
        return notificationService.markAsRead(id, authentication);
    }

    @PatchMapping("/read-all")
    public List<NotificationResponse> markAllAsRead(Authentication authentication) {
        return notificationService.markAllAsRead(authentication);
    }
}
