export type ListingReportReason = "WRONG_INFORMATION" | "FAKE_LISTING" | "DUPLICATE_LISTING" | "INAPPROPRIATE_CONTENT" | "SUSPECTED_FRAUD" | "OTHER";
export const listingReportReasonLabels: Record<ListingReportReason, string> = {
  WRONG_INFORMATION: "Thông tin xe không đúng",
  FAKE_LISTING: "Tin đăng giả hoặc xe không tồn tại",
  DUPLICATE_LISTING: "Tin đăng trùng lặp",
  INAPPROPRIATE_CONTENT: "Hình ảnh hoặc nội dung không phù hợp",
  SUSPECTED_FRAUD: "Có dấu hiệu lừa đảo",
  OTHER: "Lý do khác",
};
export type MarketplaceListingReport = {
  id: number;
  listingPublicId: string;
  listingTitle: string;
  listingStatus: string;
  reasonCode: ListingReportReason;
  details: string;
  evidenceUrl: string | null;
  status: "OPEN" | "RESOLVED" | "DISMISSED";
  resolution: "HIDE" | "ACKNOWLEDGE" | "DISMISS" | null;
  resolutionNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
};

export type ListingReportResult = { duplicate: boolean; reportId?: number };

export const listingReportStatusLabels: Record<MarketplaceListingReport["status"], string> = {
  OPEN: "Đang chờ xử lý", RESOLVED: "Đã xử lý", DISMISSED: "Đã bỏ qua",
};

export const listingReportResolutionLabels: Record<NonNullable<MarketplaceListingReport["resolution"]>, string> = {
  HIDE: "Đã ẩn tin", ACKNOWLEDGE: "Đã ghi nhận", DISMISS: "Không phát hiện vi phạm",
};

export function listingReportLink(id?: number) {
  return id ? "/my-reports?report=" + id : "/my-reports";
}

export function listingReportEvidenceUrl(value?: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}
