package com.ebike.supportModule.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record SupportTicketCreateRequest(
    @NotBlank @Size(max = 160) String requesterName,
    @NotBlank @Email @Size(max = 255) String requesterEmail,
    @Size(max = 40) String category,
    @NotBlank @Size(max = 220) String subject,
    @NotBlank @Size(max = 10000) String message,
    @Size(max = 36) String listingPublicId
) {}
