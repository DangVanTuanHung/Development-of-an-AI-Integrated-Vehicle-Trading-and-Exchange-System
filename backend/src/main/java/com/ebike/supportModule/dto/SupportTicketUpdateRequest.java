package com.ebike.supportModule.dto;

import jakarta.validation.constraints.Size;

public record SupportTicketUpdateRequest(
    @Size(max = 30) String status,
    @Size(max = 20) String priority,
    @Size(max = 5000) String staffNote,
    @Size(max = 120) String assignedTo,
    @Size(max = 5000) String customerReply,
    @Size(max = 5000) String resolutionNote
) {}
