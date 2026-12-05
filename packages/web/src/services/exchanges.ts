import { apiClient } from "@ebike/shared-code/api";

export type ExchangePayer = "INITIATOR" | "RECIPIENT" | "NONE";
export type ExchangeStatus = "PENDING" | "COUNTERED" | "AGREED" | "REJECTED" | "WITHDRAWN" | "EXPIRED" | "CANCELLED" | "COMPLETED";
export type ExchangeTransactionStatus = "AGREED" | "VIEWING_PENDING" | "INSPECTION_PENDING" | "PAYMENT_PENDING" | "HANDOVER_PENDING" | "CANCELLATION_REQUESTED" | "DISPUTED" | "CANCELLED" | "COMPLETED";
export type ExchangeOffer = { id: number; version: number; proposerId: number; payerId: number | null; amount: number; message: string | null; createdAt: string };
export type ExchangeConfirmation = { userId: number; kind: "INSPECTION" | "PAYMENT" | "HANDOVER"; createdAt: string };
export type ExchangeHistory = { actorId: number | null; fromStatus: string | null; toStatus: ExchangeTransactionStatus; note: string | null; createdAt: string };
export type ExchangeViewing = { requestPublicId: string; listingPublicId: string; status: string; createdAt: string };
export type ExchangeTransaction = { publicId: string; status: ExchangeTransactionStatus; cancellationRequestedBy: number | null; cancellationReason: string | null; createdAt: string; updatedAt: string; completedAt: string | null; confirmations: ExchangeConfirmation[]; history: ExchangeHistory[]; viewings: ExchangeViewing[] };
export type ExchangeDetail = {
  publicId: string; status: ExchangeStatus; initiatorId: number; recipientId: number; currentOfferId: number;
  initiatorName: string; recipientName: string; createdAt: string; updatedAt: string;
  offeredListingPublicId: string; offeredTitle: string; offeredPrice: number; offeredStatus: string; offeredImageUrl: string | null;
  requestedListingPublicId: string; requestedTitle: string; requestedPrice: number; requestedStatus: string; requestedImageUrl: string | null;
  offers: ExchangeOffer[]; transaction: ExchangeTransaction | null;
};

const root = "/marketplace/exchanges";
export const exchangeAPI = {
  list: async () => (await apiClient.get<ExchangeDetail[]>(root)).data,
  detail: async (id: string) => (await apiClient.get<ExchangeDetail>(root + "/" + id)).data,
  create: async (input: { offeredListingId: string; requestedListingId: string; payer: ExchangePayer; amount: number; message: string }) =>
    (await apiClient.post<ExchangeDetail>(root, input)).data,
  counter: async (id: string, input: { payer: ExchangePayer; amount: number; message: string }) =>
    (await apiClient.post<ExchangeDetail>(root + "/" + id + "/counter", input)).data,
  accept: async (id: string) => (await apiClient.post<ExchangeDetail>(root + "/" + id + "/accept")).data,
  reject: async (id: string) => (await apiClient.post<ExchangeDetail>(root + "/" + id + "/reject")).data,
  withdraw: async (id: string) => (await apiClient.post<ExchangeDetail>(root + "/" + id + "/withdraw")).data,
  advance: async (id: string, step: "START_VIEWING" | "START_INSPECTION") =>
    (await apiClient.post<ExchangeDetail>(root + "/" + id + "/advance", { step })).data,
  confirm: async (id: string, kind: ExchangeConfirmation["kind"]) =>
    (await apiClient.post<ExchangeDetail>(root + "/" + id + "/confirm", { kind })).data,
  cancel: async (id: string, reason: string) => (await apiClient.post<ExchangeDetail>(root + "/" + id + "/cancel", { reason })).data,
  respondCancellation: async (id: string, accept: boolean) =>
    (await apiClient.post<ExchangeDetail>(root + "/" + id + "/cancel/respond", { accept })).data,
};
