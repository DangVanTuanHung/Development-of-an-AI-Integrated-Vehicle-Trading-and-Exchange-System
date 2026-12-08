const offerLabels: Record<string, string> = {
  PENDING: "Chờ phản hồi",
  COUNTERED: "Có đề nghị lại",
  ACCEPTED: "Đã chấp nhận",
  REJECTED: "Đã từ chối",
  WITHDRAWN: "Đã rút đề nghị",
  EXPIRED: "Đề nghị hết hạn",
};

const transactionLabels: Record<string, string> = {
  CREATED: "Đã tạo giao dịch",
  DEPOSIT_PENDING: "Chờ đặt cọc",
  DEPOSIT_PAID: "Đã thanh toán tiền cọc",
  INSPECTION_PENDING: "Chờ kiểm tra xe",
  INSPECTION_PASSED: "Xe đã đạt kiểm tra",
  INSPECTION_FAILED: "Xe không đạt kiểm tra",
  FINAL_PAYMENT_PENDING: "Chờ thanh toán phần còn lại",
  FULLY_PAID: "Đã thanh toán đủ",
  HANDOVER_CONFIRMED: "Đã xác nhận bàn giao",
  COMPLETED: "Đã hoàn tất giao dịch",
  CANCELLATION_REQUESTED: "Chờ xác nhận hủy giao dịch",
  CANCELLED: "Đã hủy giao dịch",
  DISPUTED: "Đang có tranh chấp",
  REFUND_PENDING: "Đang chờ hoàn tiền",
  REFUNDED: "Đã hoàn tiền",
};

const paymentLabels: Record<string, string> = {
  PENDING: "Chờ xác nhận thanh toán",
  PROCESSING: "Đang xử lý thanh toán",
  PAID: "Đã xác nhận thanh toán",
  FAILED: "Thanh toán thất bại",
  CANCELLED: "Đã hủy thanh toán",
  REFUND_PENDING: "Đang chờ hoàn tiền",
  PARTIALLY_REFUNDED: "Đã hoàn tiền một phần",
  REFUNDED: "Đã hoàn tiền",
};

function statusLabel(labels: Record<string, string>, value: unknown) {
  const label = typeof value === "string" ? labels[value.trim().toUpperCase()] : undefined;
  return typeof label === "string" ? label : "Chưa cập nhật trạng thái";
}

export const marketplaceOfferStatusLabel = (value: unknown) => statusLabel(offerLabels, value);
export const marketplaceTransactionStatusLabel = (value: unknown) => statusLabel(transactionLabels, value);
export const marketplacePaymentStatusLabel = (value: unknown) => statusLabel(paymentLabels, value);

export const marketplaceStatusTone = (value: unknown): "success" | "warning" | "danger" | "neutral" => {
  const status = String(value || "").toUpperCase();
  if (["ACCEPTED", "PAID", "FULLY_PAID", "DEPOSIT_PAID", "INSPECTION_PASSED", "HANDOVER_CONFIRMED", "COMPLETED"].includes(status)) return "success";
  if (["REJECTED", "FAILED", "INSPECTION_FAILED", "DISPUTED"].includes(status)) return "danger";
  if (["WITHDRAWN", "EXPIRED", "CANCELLED", "REFUNDED", "PARTIALLY_REFUNDED"].includes(status)) return "neutral";
  return "warning";
};

// Number of completed milestones: agreed price, full payment, handover.
// Interrupted or unknown states have no linear progress indicator.
export const marketplaceTransactionProgress = (value: unknown): number | null => {
  const status = String(value || "").toUpperCase();
  if (status === "COMPLETED") return 3;
  if (["FULLY_PAID", "HANDOVER_CONFIRMED"].includes(status)) return 2;
  if (["CREATED", "DEPOSIT_PENDING", "DEPOSIT_PAID", "INSPECTION_PENDING", "INSPECTION_PASSED", "FINAL_PAYMENT_PENDING"].includes(status)) return 1;
  return null;
};
