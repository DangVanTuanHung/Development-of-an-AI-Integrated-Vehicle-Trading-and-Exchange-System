export type ListingManagementAction = "hide" | "relist" | "sold" | "renew";
export type ListingManagementStatistics = {
  viewCount: number;
  favoriteCount: number;
  contactCount: number;
  offerCount: number;
  expiresAt: string | null;
  priceHistory: { previousPrice: number | null; price: number; createdAt: string }[];
};

const availableByStatus: Record<string, ListingManagementAction[]> = {
  PUBLISHED: ["hide", "renew", "sold"],
  PENDING_REVIEW: ["hide"],
  HIDDEN: ["relist", "sold"],
  ARCHIVED: ["relist"],
  EXPIRED: ["renew", "relist"],
  REJECTED: ["relist"],
};

export const listingManagementActions = (status: string) => availableByStatus[status] || [];

export const listingManagementLabels: Record<ListingManagementAction, { label: string; confirmation: string }> = {
  hide: { label: "Ẩn tin", confirmation: "Tạm ẩn tin khỏi danh sách xe công khai?" },
  relist: { label: "Đưa về bản nháp", confirmation: "Đưa tin về bản nháp để chỉnh sửa và gửi duyệt lại?" },
  sold: { label: "Đánh dấu đã bán", confirmation: "Xác nhận xe đã bán và ngừng nhận đề nghị mới?" },
  renew: { label: "Gia hạn tin", confirmation: "Gia hạn tin thêm 30 ngày? Tin hết hạn sẽ chuyển sang chờ duyệt." },
};
