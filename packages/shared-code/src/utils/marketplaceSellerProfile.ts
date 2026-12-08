export type MarketplaceSellerSummary = {
  verified: boolean;
  soldCount: number;
  activeCount: number;
  responseRate: number | null;
  responseSampleSize: number;
  lastReplyAt: string | null;
  averageRating: number | null;
  reviewCount: number;
};
export type MarketplaceSellerProfile = {
  id: number;
  name: string;
  avatarUrl: string | null;
  memberSince: string;
  listingLocation: string | null;
  summary: MarketplaceSellerSummary;
  following: boolean;
  followerCount: number;
  listings: Array<{ publicId: string; title: string; price: number; status: string; imageUrl: string | null; province: string; district: string | null; publishedAt: string | null }>;
  reviews: Array<{ publicId: string; reviewerName: string; reviewerAvatarUrl: string | null; rating: number; tag: string | null; comment: string; listingTitle: string | null; createdAt: string }>;
  reviewableTransactions: Array<{ publicId: string; kind: "SALE" | "EXCHANGE"; listingTitle: string }>;
};

export const marketplaceSellerReviewTags = ["Xe đúng mô tả", "Giao tiếp lịch sự", "Thủ tục thuận tiện", "Giao xe đúng hẹn"] as const;

export type MarketplaceSellerReviewInput = {
  transactionPublicId: string;
  kind: "SALE" | "EXCHANGE";
  rating: number;
  tag?: string;
  comment: string;
};
