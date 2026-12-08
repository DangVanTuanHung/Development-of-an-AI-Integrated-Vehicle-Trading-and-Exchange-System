export type TradePaymentFields = {
  payerId?: number;
  payeeId?: number;
  buyerId?: number;
  sellerId?: number;
  status?: string;
  paymentPublicId?: string | null;
  paymentStatus?: string | null;
  paymentProvider?: string | null;
  paymentStage?: string | null;
};

export function tradePaymentActions(transaction: TradePaymentFields, viewerId: number) {
  const payer = Number(transaction.payerId ?? transaction.buyerId) === viewerId;
  const payee = Number(transaction.payeeId ?? transaction.sellerId) === viewerId;
  const status = transaction.status || "";
  const active = ["DEPOSIT_PENDING", "DEPOSIT_PAID", "INSPECTION_PENDING", "INSPECTION_PASSED", "FINAL_PAYMENT_PENDING"].includes(status);
  const pending = transaction.paymentStatus === "PENDING";
  const processing = transaction.paymentStatus === "PROCESSING";
  const manualPayment = Boolean(transaction.paymentPublicId)
    && ["BANK_TRANSFER", "CASH_ON_DELIVERY"].includes(transaction.paymentProvider || "");
  const finalStage = ["DEPOSIT_PAID", "INSPECTION_PENDING", "INSPECTION_PASSED", "FINAL_PAYMENT_PENDING"].includes(status);
  return {
    createDeposit: payer && status === "DEPOSIT_PENDING" && !pending && !processing,
    createFinal: payer && finalStage && !pending && !processing,
    createCash: payer && (status === "DEPOSIT_PENDING" || finalStage) && !pending && !processing,
    markSent: payer && active && manualPayment && pending,
    cancel: payer && active && manualPayment && pending,
    confirm: payee && active && manualPayment && processing,
  };
}
