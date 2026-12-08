export type HandoverFields = {
  handoverRevision?: number;
  handoverAt?: string | null;
  handoverLocation?: string | null;
  handoverNote?: string | null;
  buyerAgreedAt?: string | null;
  sellerAgreedAt?: string | null;
  buyerConfirmedAt?: string | null;
  sellerConfirmedAt?: string | null;
  handoverEvidenceCount?: number;
};

export function handoverActions(transaction: HandoverFields, status: string, isBuyer: boolean) {
  const revision = transaction.handoverRevision;
  const available = typeof revision === "number" && Number.isInteger(revision) && revision >= 0
    && ["FULLY_PAID", "DEPOSIT_PAID", "INSPECTION_PENDING", "INSPECTION_PASSED", "FINAL_PAYMENT_PENDING", "DEPOSIT_PENDING", "CREATED"].includes(status);
  const agreed = isBuyer ? transaction.buyerAgreedAt : transaction.sellerAgreedAt;
  const confirmed = isBuyer ? transaction.buyerConfirmedAt : transaction.sellerConfirmedAt;
  const bothAgreed = Boolean(transaction.buyerAgreedAt && transaction.sellerAgreedAt);
  const hasEvidence = Number(transaction.handoverEvidenceCount) > 0;
  return {
    available,
    canPropose: available && !transaction.buyerConfirmedAt && !transaction.sellerConfirmedAt,
    canAgree: available && Boolean(transaction.handoverAt) && !agreed,
    canConfirm: available && status === "FULLY_PAID" && Boolean(transaction.handoverAt) && bothAgreed && hasEvidence && !confirmed,
    bothAgreed,
    confirmed: Boolean(confirmed),
    hasEvidence,
  };
}
