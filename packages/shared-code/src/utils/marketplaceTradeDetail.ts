export type TradeHistoryEvent = {
  id: number;
  type: string;
  fromStatus: string | null;
  toStatus: string;
  note: string | null;
  actor: string | null;
  createdAt: string;
};

export type TradeRefund = {
  publicId: string;
  paymentReference: string;
  amount: number;
  reason: string;
  status: string;
  transferReference: string | null;
  sentAt: string | null;
  receivedAt: string | null;
};

export type TradeDispute = {
  publicId: string;
  description: string;
  status: string;
  resolution: string | null;
  createdAt: string;
  resolvedAt: string | null;
};

export type TradeEvidence = {
  publicId: string;
  fileName: string;
  size: number;
  mimeType: string;
  createdAt: string;
};

export type MarketplaceTradeDetail = {
  publicId: string;
  transactionNumber: string;
  listingPublicId: string;
  listingTitle: string;
  buyerId: number;
  sellerId: number;
  payerId: number;
  payeeId: number;
  status: string;
  cancellationRequestedBy: number | null;
  cancellationReason: string | null;
  history: TradeHistoryEvent[];
  refunds: TradeRefund[];
  evidence: TradeEvidence[];
  disputes: TradeDispute[];
};

const terminal = ["CANCELLED", "REFUNDED", "COMPLETED"];

export function tradeLifecycleActions(trade: MarketplaceTradeDetail, viewerId?: number) {
  const participant = trade.buyerId === viewerId || trade.sellerId === viewerId;
  const cancellationPending = trade.status === "CANCELLATION_REQUESTED";
  const requester = trade.cancellationRequestedBy === viewerId;
  return {
    openDispute: participant && !terminal.includes(trade.status) && trade.status !== "DISPUTED",
    requestCancellation: participant && !terminal.includes(trade.status)
      && !["DISPUTED", "REFUND_PENDING", "CANCELLATION_REQUESTED"].includes(trade.status),
    respondCancellation: participant && cancellationPending && !requester,
    withdrawCancellation: participant && cancellationPending && requester,
    sendRefund: participant && trade.status === "REFUND_PENDING" && trade.payeeId === viewerId,
    receiveRefund: participant && trade.status === "REFUND_PENDING" && trade.payerId === viewerId,
  };
}

const eventLabels: Record<string, string> = {
  OFFER_ACCEPTED: "Chấp nhận đề nghị",
  PAYMENT_REQUESTED: "Tạo yêu cầu thanh toán",
  CASH_SELECTED: "Chọn thanh toán tiền mặt",
  PAYER_REPORTED_SENT: "Báo đã gửi tiền",
  PAYMENT_RECEIVED: "Xác nhận đã nhận tiền",
  PAYMENT_CANCELLED: "Hủy yêu cầu thanh toán",
  HANDOVER_PROPOSED: "Đề xuất lịch bàn giao",
  HANDOVER_AGREE: "Đồng ý lịch bàn giao",
  HANDOVER_CONFIRM: "Xác nhận bàn giao",
  EVIDENCE_UPLOADED: "Bổ sung bằng chứng",
  BOTH_CONFIRMED_HANDOVER: "Cả hai bên xác nhận bàn giao",
  CANCELLATION_REQUESTED: "Gửi yêu cầu hủy giao dịch",
  CANCELLATION_APPROVED: "Chấp thuận hủy giao dịch",
  CANCELLATION_REJECT: "Từ chối hủy giao dịch",
  CANCELLATION_WITHDRAW: "Rút yêu cầu hủy giao dịch",
  REFUND_REPORTED_SENT: "Báo đã gửi tiền hoàn",
  REFUND_RECEIVED: "Xác nhận đã nhận tiền hoàn",
  DISPUTE_OPENED: "Mở tranh chấp",
  DISPUTE_RESOLVED: "Xử lý tranh chấp",
};

const disputeLabels: Record<string, string> = {
  OPEN: "Chờ xử lý", UNDER_REVIEW: "Đang xem xét", WAITING_EVIDENCE: "Chờ bằng chứng", CLOSED: "Đã xử lý",
};

const refundLabels: Record<string, string> = {
  APPROVED: "Chờ gửi tiền hoàn", PROCESSING: "Chờ xác nhận đã nhận", COMPLETED: "Đã hoàn tiền",
  REQUESTED: "Chờ duyệt", REJECTED: "Đã từ chối",
};

export const tradeEventLabel = (type: string) => eventLabels[type] || "Cập nhật giao dịch";
export const tradeDisputeLabel = (status: string) => disputeLabels[status] || "Chưa cập nhật trạng thái";
export const tradeRefundLabel = (status: string) => refundLabels[status] || "Chưa cập nhật trạng thái";
