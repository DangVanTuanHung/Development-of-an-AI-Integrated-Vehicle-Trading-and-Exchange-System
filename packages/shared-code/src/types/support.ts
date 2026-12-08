export type SupportTicketStatus = "OPEN" | "IN_PROGRESS" | "WAITING_CUSTOMER" | "RESOLVED" | "CLOSED";
export type SupportTicketPriority = "LOW" | "NORMAL" | "HIGH" | "URGENT";
export interface SupportTicket {
  id: number; ticketCode: string; requesterName: string; requesterEmail: string; category: string;
  subject: string; message: string; status: SupportTicketStatus; priority: SupportTicketPriority;
  staffNote?: string | null; customerReply?: string | null; resolutionNote?: string | null; assignedTo?: string | null;
  listingPublicId?: string | null; listingTitle?: string | null; listingStatus?: string | null; listingImageUrl?: string | null;
  createdAt: string; updatedAt: string; resolvedAt?: string | null;
  history?: Array<{ actor: string; fromStatus?: string | null; toStatus: SupportTicketStatus; note?: string | null; createdAt: string }>;
}
export interface SupportTicketCreateRequest { requesterName: string; requesterEmail: string; category: string; subject: string; message: string; listingPublicId?: string; }
