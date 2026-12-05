package com.ebike.supportModule.dto;
import java.time.LocalDateTime;
public record SupportTicketResponse(Long id, String ticketCode, String requesterName, String requesterEmail, String category, String subject, String message, String status, String priority, String staffNote, String customerReply, String resolutionNote, String assignedTo, String listingPublicId, String listingTitle, String listingStatus, String listingImageUrl, LocalDateTime createdAt, LocalDateTime updatedAt, LocalDateTime resolvedAt, java.util.List<SupportTicketEventResponse> history) {}
