import { apiClient } from "@ebike/shared-code/api";
import type { MarketplaceListing } from "./marketplace";

export type ComparisonPriority = "BALANCED" | "PRICE" | "MILEAGE" | "YEAR" | "RANGE";
export type MarketValuation = {
  status: string; low: number | null; high: number | null; explanation: string;
  sampleCount: number; estimatedAt: string | null; matchedModel: string | null;
  references: { id: string; title: string; price: number; sourceName: string; sourceUrl: string; sourceDate: string }[];
};
export type ListingComparison = {
  listings: MarketplaceListing[];
  differences: { leftId: string; rightId: string; priceDifference: number | null; mileageDifference: number | null; yearDifference: number | null; sameCategory: boolean }[];
  marketPrices: { publicId: string; valuation: MarketValuation }[];
};
export type ComparisonAnalysis = {
  comparison: ListingComparison;
  aiUsed: boolean; statusMessage: string; recommendedPublicId: string | null;
  recommendationReasons: string[]; highlights: string[]; caveats: string[];
  assessments: { publicId: string; advantages: string[]; limitations: string[]; missingData: string[] }[];
};
export const listingComparisonAPI = {
  compare: async (ids: string[], signal?: AbortSignal) =>
    (await apiClient.get<ListingComparison>("/marketplace/comparisons", { params: { ids: ids.join(",") }, signal })).data,
  analyze: async (payload: { listingIds: string[]; budget?: number; needs: string; priority: ComparisonPriority }, signal?: AbortSignal) =>
    (await apiClient.post<ComparisonAnalysis>("/marketplace/comparisons/analyze", payload, { timeout: 95000, signal })).data
};
export const comparisonUrl = (ids: string[]) => "/compare-listings?ids=" + ids.join(",");
export const conditionNames: Record<string, string> = { NEW: "Mới", LIKE_NEW: "Như mới", USED: "Đã sử dụng", RESTORED: "Đã phục hồi", DAMAGED: "Cần sửa chữa" };
export const fuelNames: Record<string, string> = { GASOLINE: "Xăng", DIESEL: "Dầu", ELECTRIC: "Điện", HYBRID: "Hybrid", OTHER: "Khác" };
export const transmissionNames: Record<string, string> = { AUTOMATIC: "Tự động", MANUAL: "Số sàn", CVT: "CVT", SINGLE_SPEED: "Một cấp", OTHER: "Khác" };
export const isListingId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
