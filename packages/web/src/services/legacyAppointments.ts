import { apiClient } from "@ebike/shared-code/api";

export type MarketplaceAppointment = {
  publicId: string;
  listingId: number;
  listingTitle: string;
  buyerId: number;
  sellerId: number;
  buyerName: string;
  sellerName: string;
  scheduledAt: string;
  location: string;
  note?: string;
  sellerNote?: string;
  proposedBy:number;
  revision:number;
  status: "REQUESTED" | "CONFIRMED" | "DECLINED" | "COMPLETED" | "CANCELLED";
  createdAt: string;
  respondedAt?: string;
};

export const legacyAppointments = {
  list: async () => (await apiClient.get<MarketplaceAppointment[]>("/marketplace/appointments/mine")).data,
  update: async (appointmentId: string, payload: { status: string; revision: number; scheduledAt?: string; location?: string; note?: string }) =>
    (await apiClient.patch<MarketplaceAppointment>(`/marketplace/appointments/${appointmentId}`, payload)).data,
};
