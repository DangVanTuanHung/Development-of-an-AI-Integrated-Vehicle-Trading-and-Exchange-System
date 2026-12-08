package com.ebike.notificationModule.service;

import com.ebike.authModule.entity.User;
import com.ebike.authModule.repository.UserRepository;
import com.ebike.notificationModule.dto.response.NotificationResponse;
import com.ebike.notificationModule.entity.Notification;
import com.ebike.notificationModule.entity.NotificationType;
import com.ebike.notificationModule.repository.NotificationRepository;
import com.ebike.notificationModule.service.impl.NotificationServiceImpl;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class NotificationHistoryTest {
    private final NotificationRepository repository = mock(NotificationRepository.class);
    private final UserRepository users = mock(UserRepository.class);
    private final NotificationServiceImpl service = new NotificationServiceImpl(repository, users, mock(NotificationStreamService.class));

    @Test
    void returnsTheLastVisibleNotificationAsTheCursor() {
        User user = new User();
        user.setId(19L);
        Authentication auth = mock(Authentication.class);
        when(auth.getName()).thenReturn("reader");
        when(users.findByUsername("reader")).thenReturn(Optional.of(user));
        List<Notification> results = List.of(notification(91), notification(87), notification(70));
        when(repository.findHistory(19L, 100L, true, PageRequest.of(0, 3))).thenReturn(results);
        when(repository.countByUserIdAndReadAtIsNull(19L)).thenReturn(7L);

        var page = service.history(auth, 100L, 2, true);

        assertEquals(List.of(91L, 87L), page.items().stream().map(NotificationResponse::id).toList());
        assertEquals(87L, page.nextBeforeId());
        assertEquals(7L, page.unreadCount());
    }

    @Test
    void rejectsOutOfRangeCursorAndPageSizeBeforeQuerying() {
        var invalidCursor = assertThrows(ResponseStatusException.class, () -> service.history(null, 0L, 20, false));
        var invalidLimit = assertThrows(ResponseStatusException.class, () -> service.history(null, null, 51, false));
        assertEquals(HttpStatus.BAD_REQUEST, invalidCursor.getStatusCode());
        assertEquals(HttpStatus.BAD_REQUEST, invalidLimit.getStatusCode());
        verifyNoInteractions(repository);
    }

    private Notification notification(long id) {
        Notification notification = mock(Notification.class);
        when(notification.getId()).thenReturn(id);
        when(notification.getType()).thenReturn(NotificationType.MARKETPLACE);
        when(notification.getCreatedAt()).thenReturn(LocalDateTime.of(2026, 12, 1, 9, 0));
        return notification;
    }
}
