package com.ebike.supportModule.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CustomerTicketReplyRequest(@NotBlank @Size(max = 5000) String message) {}
