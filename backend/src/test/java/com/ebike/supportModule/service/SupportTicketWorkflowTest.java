package com.ebike.supportModule.service;

import com.ebike.authModule.repository.UserRepository;
import com.ebike.supportModule.dto.SupportTicketUpdateRequest;
import com.ebike.supportModule.entity.SupportTicket;
import com.ebike.supportModule.repository.SupportTicketRepository;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class SupportTicketWorkflowTest {
    private final SupportTicketRepository repository = mock(SupportTicketRepository.class);
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final Authentication actor = mock(Authentication.class);
    private final SupportTicketService service = new SupportTicketService(repository, mock(UserRepository.class), jdbc);

    private SupportTicket ticket(String status) {
        SupportTicket ticket = new SupportTicket();
        ticket.setStatus(status);
        ticket.setPriority("NORMAL");
        when(repository.findById(1L)).thenReturn(Optional.of(ticket));
        when(repository.saveAndFlush(ticket)).thenReturn(ticket);
        when(actor.getName()).thenReturn("manager");
        return ticket;
    }

    @Test
    void cannotSkipTriageToCloseTicket() {
        ticket("OPEN");
        ResponseStatusException error = assertThrows(ResponseStatusException.class, () ->
            service.update(1L, new SupportTicketUpdateRequest("RESOLVED", null, null, null, null, "Đã kiểm tra xe"), actor));
        assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
        verify(repository, never()).saveAndFlush(any());
    }

    @Test
    void waitingForCustomerRequiresSpecificQuestion() {
        ticket("IN_PROGRESS");
        ResponseStatusException error = assertThrows(ResponseStatusException.class, () ->
            service.update(1L, new SupportTicketUpdateRequest("WAITING_CUSTOMER", null, null, null, null, null), actor));
        assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
        verify(repository, never()).saveAndFlush(any());
    }

    @Test
    void resolvingRequiresRecordedOutcome() {
        ticket("IN_PROGRESS");
        ResponseStatusException error = assertThrows(ResponseStatusException.class, () ->
            service.update(1L, new SupportTicketUpdateRequest("RESOLVED", null, null, null, null, "Đã xong"), actor));
        assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
    }

    @Test
    void resolutionIsRecordedAndTimestamped() {
        SupportTicket ticket = ticket("IN_PROGRESS");
        service.update(1L, new SupportTicketUpdateRequest("RESOLVED", "HIGH", "Kiểm tra ảnh", null, null, "Đã xác minh ảnh xe và xử lý báo cáo"), actor);
        assertEquals("RESOLVED", ticket.getStatus());
        assertEquals("HIGH", ticket.getPriority());
        assertEquals("Đã xác minh ảnh xe và xử lý báo cáo", ticket.getResolutionNote());
        verify(jdbc).update(contains("support_ticket_events"), any(), eq("manager"), eq("IN_PROGRESS"), eq("RESOLVED"), any(), eq(true));
    }

    @Test
    void updatingResolvedTicketPriorityPreservesOriginalResolutionTimestamp() {
        SupportTicket resolved = ticket("RESOLVED");
        var original = java.time.LocalDateTime.of(2026, 12, 1, 9, 30);
        resolved.setResolvedAt(original);
        resolved.setResolutionNote("Recorded result for the customer");

        service.update(1L, new SupportTicketUpdateRequest("RESOLVED", "URGENT", null, null, null, null), actor);

        assertEquals(original, resolved.getResolvedAt());
        assertEquals("URGENT", resolved.getPriority());
        assertEquals("Recorded result for the customer", resolved.getResolutionNote());
    }
}
