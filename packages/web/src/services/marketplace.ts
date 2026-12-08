import type { SavedMarketplaceSearch } from "../../../shared-code/src/utils/marketplaceSavedSearch";
import type { ListingManagementAction, ListingManagementStatistics } from "../../../shared-code/src/utils/marketplaceListingManagement";
import type { MarketplaceCounterOffer, MarketplaceOffer } from "../../../shared-code/src/utils/marketplaceOfferNegotiation";
import type { MarketplaceTradeDetail } from "../../../shared-code/src/utils/marketplaceTradeDetail";
import { apiClient } from "@ebike/shared-code/api";
import { API_BASE_URL } from "@ebike/shared-code/config";

export type MarketplaceCategory = { id: number; name: string; slug: string; parentId: number | null };
export type MarketplaceBrand = { id: number; name: string; slug: string };
export type MarketplaceModel = { id: number; name: string; slug: string; brandId: number; categoryId: number };
import type { MarketplaceSellerProfile, MarketplaceSellerReviewInput, MarketplaceSellerSummary } from "../../../shared-code/src/utils/marketplaceSellerProfile";
export type { MarketplaceSellerProfile, MarketplaceSellerSummary } from "../../../shared-code/src/utils/marketplaceSellerProfile";

import type { ListingReportReason, ListingReportResult, MarketplaceListingReport } from "../../../shared-code/src/utils/marketplaceListingReport";
export type { ListingReportReason, MarketplaceListingReport } from "../../../shared-code/src/utils/marketplaceListingReport";
export { listingReportReasonLabels } from "../../../shared-code/src/utils/marketplaceListingReport";

export type MarketplaceListing = {
  id: number;
  publicId: string;
  sellerId: number;
  sellerName: string;
  sellerPhone?: string;
  sellerAvatarUrl?: string | null;
  categoryId: number;
  brandId: number | null;
  modelId: number | null;
  title: string;
  slug: string;
  description: string;
  listingType: "SALE" | "EXCHANGE" | "SALE_OR_EXCHANGE";
  condition: "NEW" | "LIKE_NEW" | "USED" | "RESTORED" | "DAMAGED";
  status: string;
  moderationNote?: string;
  price: number;
  negotiable: boolean;
  exchangeAllowed: boolean;
  province: string;
  district?: string;
  addressText?: string;
  imageUrl?: string;
  images: string[];
  manufactureYear?: number;
  registrationYear?: number;
  mileageKm?: number;
  exteriorColor?: string;
  fuelType?: string;
  transmission?: string;
  engineCapacityCc?: number;
  rangeKm?: number;
  seats?: number;
  ownersCount?: number;
  origin?: string;
  viewCount: number;
  favoriteCount: number;
  publishedAt?: string;
  createdAt: string;
};
export type MarketplaceMessage = { publicId: string; senderId: number; senderName: string; messageType: "TEXT" | "IMAGE" | "VIDEO" | "DOCUMENT" | "LOCATION"; content?: string; attachmentUrl?: string; fileName?: string; mimeType?: string; latitude?: string; longitude?: string; read?: boolean; createdAt: string };
export type MarketplaceConversation = { publicId: string; listingPublicId: string; listingTitle: string; listingImageUrl?: string; listingPrice?: number; otherName: string; otherAvatarUrl?: string; otherPhone?: string | null; lastMessage?: string; lastMessageAt?: string; unreadCount: number };
export type MarketplaceDraftAdvice = { title: string; description: string; suggestedPrice?: number; priceLow?: number; priceHigh?: number; completeness: number; missing: string[]; aiUsed: boolean };
export type MarketplaceVisionResult = { visionAvailable: boolean; title?: string; description?: string; categorySlug?: string; brand?: string; model?: string; variant?: string; manufactureYear?: number; registrationYear?: number; mileageKm?: number; exteriorColor?: string; fuelType?: string; transmission?: string; engineCapacityCc?: number; rangeKm?: number; seats?: number; origin?: string; condition?: string; confidence: number; detectedFeatures: string[]; imageFeedback: string[]; requiredFields: string[] };

export const marketplaceAPI = {
  recordView: async (id: string) => { await apiClient.post("/marketplace/discovery/recent/" + id); },
  recentViews: async (signal?: AbortSignal) => (await apiClient.get<MarketplaceListing[]>("/marketplace/discovery/recent", { signal })).data,
  clearRecentViews: async () => { await apiClient.delete("/marketplace/discovery/recent"); },
  categories: async () => (await apiClient.get<MarketplaceCategory[]>("/marketplace/categories")).data,
    brands: async () => (await apiClient.get<MarketplaceBrand[]>("/marketplace/brands")).data,
    models: async () => (await apiClient.get<MarketplaceModel[]>("/marketplace/models")).data,
  listings: async () => (await apiClient.get<MarketplaceListing[]>("/marketplace/listings")).data,
  savedSearches: async (signal?: AbortSignal) =>
    (await apiClient.get<SavedMarketplaceSearch[]>("/marketplace/discovery/saved", { signal })).data,
  saveSearch: async (name: string, filters: Record<string, string>) =>
    (await apiClient.post("/marketplace/discovery/saved", { name, filters })).data,
  removeSearch: async (id: number) =>
    (await apiClient.delete("/marketplace/discovery/saved/" + id)).data,
  ownListings: async () => (await apiClient.get<MarketplaceListing[]>("/marketplace/seller/listings")).data,
  detail: async (publicId: string) => (await apiClient.get<MarketplaceListing>(`/marketplace/listings/${publicId}`)).data,
  sellerSummary: async (publicId: string) =>
    (await apiClient.get<MarketplaceSellerSummary>(`/marketplace/listings/${publicId}/seller-summary`)).data,
  sellerProfile: async (sellerId: number | string) =>
    (await apiClient.get<MarketplaceSellerProfile>(`/marketplace/sellers/${sellerId}`)).data,
  reviewSeller: async (sellerId: number | string, payload: MarketplaceSellerReviewInput) =>
    (await apiClient.post<{ created: boolean }>(`/marketplace/sellers/${sellerId}/reviews`, payload)).data,
  setSellerFollow: async (sellerId: number | string, following: boolean) =>
    (await apiClient.request<{ following: boolean; followerCount: number }>({
      url: `/marketplace/sellers/${sellerId}/follow`, method: following ? "PUT" : "DELETE",
    })).data,
  editListing: async (id: string, payload: Record<string, unknown>) =>
    (await apiClient.post<MarketplaceListing>(`/marketplace/listings/${id}/edit`, payload)).data,
  removeListingImage: async (id: string, url: string) =>
    (await apiClient.post<MarketplaceListing>(`/marketplace/listings/${id}/remove-image`, { url })).data,
  manageListing: async (id: string, action: ListingManagementAction) =>
    (await apiClient.post<MarketplaceListing>(`/marketplace/listings/${id}/manage/${action}`)).data,
  listingStatistics: async (id: string, signal?: AbortSignal) =>
    (await apiClient.get<ListingManagementStatistics>(`/marketplace/listings/${id}/statistics`, { signal })).data,
  withdrawListing: async (id: string) =>
    (await apiClient.post<MarketplaceListing>(`/marketplace/listings/${id}/withdraw`)).data,
  createListing: async (payload: Record<string, unknown>) =>
    (await apiClient.post<MarketplaceListing>("/marketplace/listings", payload)).data,
  uploadListingImage: async (listingId: string, file: File) => {
    const body = new FormData();
    body.append("file", file);
    return (await apiClient.post<{ id: number; url: string; mimeType: string; size: number }>(
      `/marketplace/listings/${listingId}/images`,
      body
    )).data;
  },
  publishListing: async (listingId: string) =>
    (await apiClient.post<MarketplaceListing>(`/marketplace/listings/${listingId}/publish`)).data,
  setFavorite: async (listingId: string, saved: boolean) =>
    (await apiClient.request<{ saved: boolean }>({
      method: saved ? "PUT" : "DELETE", url: `/marketplace/listings/${listingId}/favorite`,
    })).data,
  favoriteStatus: async (listingId: string) =>
    (await apiClient.get<{ favorite: boolean }>(`/marketplace/listings/${listingId}/favorite`)).data,
  favoriteListings: async () =>
    (await apiClient.get<MarketplaceListing[]>("/marketplace/favorites")).data,
  reportListing: async (listingId: string, payload: { reasonCode: ListingReportReason; details: string; evidenceUrl?: string }) =>
    (await apiClient.post<ListingReportResult>(`/marketplace/listings/${listingId}/report`, payload)).data,
  myReports: async (signal?: AbortSignal) => (await apiClient.get<MarketplaceListingReport[]>("/marketplace/reports/mine", { signal })).data,
  assistDraft: async (payload: Record<string, unknown>) =>
    (await apiClient.post<MarketplaceDraftAdvice>("/marketplace/advisor/draft", payload)).data,
  analyzeMedia: async (files: File[]) => {
    const body = new FormData(); files.slice(0, 4).forEach((file) => body.append("files", file));
    return (await apiClient.post<MarketplaceVisionResult>("/marketplace/advisor/analyze-media", body, { timeout: 110000 })).data;
  },
  openConversation: async (listingId: string) =>
    (await apiClient.post<{ publicId: string; listingTitle: string }>(`/marketplace/listings/${listingId}/conversation`)).data,
  conversationMessages: async (conversationId: string) =>
    (await apiClient.get<MarketplaceMessage[]>(`/marketplace/conversations/${conversationId}/messages`)).data,
  sendMessage: async (conversationId: string, content: string) =>
    (await apiClient.post<MarketplaceMessage>(`/marketplace/conversations/${conversationId}/messages`, { content })).data,
  sendAttachment: async (conversationId: string, file: File) => {
    const body = new FormData(); body.append("file", file);
    return (await apiClient.post<MarketplaceMessage>(`/marketplace/conversations/${conversationId}/attachments`, body)).data;
  },
  sendLocation: async (conversationId: string, latitude: number, longitude: number) =>
    (await apiClient.post<MarketplaceMessage>(`/marketplace/conversations/${conversationId}/location`, { latitude, longitude })).data,
  setTyping: async (conversationId: string, typing: boolean) => {
    await apiClient.post(`/marketplace/conversations/${conversationId}/typing`, { typing });
  },
  typingStatus: async (conversationId: string) =>
    (await apiClient.get<{ typing: boolean }>(`/marketplace/conversations/${conversationId}/typing`)).data,
  conversations: async () =>
    (await apiClient.get<MarketplaceConversation[]>("/marketplace/conversations")).data,
  createOffer: async (listingId: string, payload: { amount: number; depositAmount: number; message?: string; policyAccepted: boolean }) =>
    (await apiClient.post<Record<string, unknown>>(`/marketplace/listings/${listingId}/offers`, payload)).data,
  myOffers: async () => (await apiClient.get<MarketplaceOffer[]>("/marketplace/offers/mine")).data,
  acceptOffer: async (offerId: string) =>
    (await apiClient.post<Record<string, unknown>>(`/marketplace/offers/${offerId}/accept`, { policyAccepted: true })).data,
  counterOffer: async (offerId: string, body: MarketplaceCounterOffer) =>
    (await apiClient.post<MarketplaceOffer>(`/marketplace/offers/${offerId}/counter`, body)).data,
  closeOffer: async (offerId: string, action: "reject" | "withdraw") =>
    (await apiClient.post<MarketplaceOffer>(`/marketplace/offers/${offerId}/${action}`)).data,
  myTransactions: async () =>
    (await apiClient.get<Array<Record<string, unknown>>>("/marketplace/transactions/mine")).data,
  tradeDetail: async (transactionId: string, signal?: AbortSignal) =>
    (await apiClient.get<MarketplaceTradeDetail>(`/marketplace/transactions/${transactionId}`, { signal })).data,
  downloadTradeEvidence: async (transactionId: string, evidenceId: string) =>
    (await apiClient.get<Blob>(`/marketplace/transactions/${transactionId}/evidence/${evidenceId}`, { responseType: "blob" })).data,
  requestTradeCancellation: async (transactionId: string, note: string) =>
    (await apiClient.post<MarketplaceTradeDetail>(`/marketplace/transactions/${transactionId}/cancellation/request`, { note })).data,
  respondToTradeCancellation: async (transactionId: string, action: "approve" | "reject" | "withdraw") =>
    (await apiClient.post<MarketplaceTradeDetail>(`/marketplace/transactions/${transactionId}/cancellation/${action}`)).data,
  openTradeDispute: async (transactionId: string, note: string) =>
    (await apiClient.post<MarketplaceTradeDetail>(`/marketplace/transactions/${transactionId}/disputes`, { note })).data,
  sendTradeRefund: async (transactionId: string, refundId: string, reference: string) =>
    (await apiClient.post<MarketplaceTradeDetail>(`/marketplace/transactions/${transactionId}/refunds/${refundId}/sent`, { reference })).data,
  confirmTradeRefund: async (transactionId: string, refundId: string) =>
    (await apiClient.post<MarketplaceTradeDetail>(`/marketplace/transactions/${transactionId}/refunds/${refundId}/received`)).data,
  createPayment: async (transactionId: string, stage: "DEPOSIT" | "FINAL", provider: "VNPAY" | "BANK_TRANSFER" | "CASH_ON_DELIVERY") =>
    (await apiClient.post<Record<string, unknown>>(`/marketplace/transactions/${transactionId}/payments`, { stage, provider })).data,
  reportMarketplacePayment: async (paymentId: string, reference: string) =>
    (await apiClient.post(`/marketplace/payments/${paymentId}/sent`, { reference })).data,
  cancelMarketplacePayment: async (paymentId: string) =>
    (await apiClient.post(`/marketplace/payments/${paymentId}/cancel`)).data,
  confirmMarketplacePayment: async (paymentId: string) =>
    (await apiClient.post<Record<string, unknown>>(`/marketplace/payments/${paymentId}/confirm`)).data,
  proposeHandover: async (transactionId: string, payload: { scheduledAt: string; location: string; note?: string; revision: number }) =>
    (await apiClient.post(`/marketplace/transactions/${transactionId}/handover/plan`, payload)).data,
  agreeHandover: async (transactionId: string, revision: number) =>
    (await apiClient.post(`/marketplace/transactions/${transactionId}/handover/agree`, { revision })).data,
  confirmHandover: async (transactionId: string, revision: number) =>
    (await apiClient.post<Record<string, unknown>>(`/marketplace/transactions/${transactionId}/handover/confirm`, { revision })).data,
  uploadHandoverEvidence: async (transactionId: string, file: File) => {
    const body = new FormData();
    body.append("file", file);
    return (await apiClient.post(`/marketplace/transactions/${transactionId}/evidence`, body)).data;
  }
};

export const formatMarketplacePrice = (price: number) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(price);

export const resolveMarketplaceMediaUrl = (url: string) =>
  url.startsWith("http") ? url : `${API_BASE_URL.replace(/\/api\/v1\/?$/, "")}${url}`;
