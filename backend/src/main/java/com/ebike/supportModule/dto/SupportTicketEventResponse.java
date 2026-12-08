package com.ebike.supportModule.dto;

import java.time.LocalDateTime;

public record SupportTicketEventResponse(String actor, String fromStatus, String toStatus, String note, LocalDateTime createdAt) {}
