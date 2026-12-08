export type MarketplaceOffer = {
  publicId: string;
  listingPublicId?: string;
  listingTitle: string;
  listingImageUrl?: string | null;
  listingProvince?: string;
  amount: number;
  depositAmount: number;
  status: string;
  buyerId: number;
  sellerId: number;
  proposedBy?: number;
  buyerName?: string;
  sellerName?: string;
  buyerPhone?: string;
  buyerEmail?: string;
  buyerAddress?: string;
  message?: string | null;
  expiresAt?: string;
  exchangeValue?: number;
  exchangeListingPublicId?: string | null;
  exchangeListingTitle?: string | null;
  parentOfferPublicId?: string | null;
};

export type MarketplaceCounterOffer = {
  amount: number;
  depositAmount: number;
  exchangeValue?: number;
  message?: string;
  policyAccepted: true;
};

export function marketplaceOfferActions(offer: MarketplaceOffer, viewerId?: number) {
  const pending = offer.status === "PENDING";
  const participant = viewerId != null && (offer.buyerId === viewerId || offer.sellerId === viewerId);
  const fromViewer = (offer.proposedBy ?? offer.buyerId) === viewerId;
  return { respond: pending && participant && !fromViewer, withdraw: pending && participant && fromViewer };
}

export function marketplaceCounterOffer(offer: MarketplaceOffer, amountInput: string, depositInput: string, message: string): MarketplaceCounterOffer {
  const price = amountInput.trim();
  const deposit = depositInput.trim() || "0";
  const amount = Number(price);
  const depositAmount = Number(deposit);
  const exchangeValue = offer.exchangeListingPublicId ? Number(offer.exchangeValue || 0) : 0;
  if (!/^\d{1,15}$/.test(price) || !/^\d{1,15}$/.test(deposit) || amount <= 0 || depositAmount > Math.abs(amount - exchangeValue)) {
    throw new Error("Nhập giá hợp lệ. Tiền cọc phải từ 0 đến số tiền cần trả hoặc bù.");
  }
  return {
    amount, depositAmount,
    ...(exchangeValue > 0 ? { exchangeValue } : {}),
    message: message.trim() || undefined,
    policyAccepted: true,
  };
}

export function orderMarketplaceOffers(offers: MarketplaceOffer[], selected?: string) {
  return [...offers].sort((left, right) => {
    if (left.publicId === right.publicId) return 0;
    if (left.publicId === selected) return -1;
    if (right.publicId === selected) return 1;
    return Number(right.status === "PENDING") - Number(left.status === "PENDING");
  });
}
