import { useState } from "react";
import { tradePaymentActions, type TradePaymentFields } from "../../../shared-code/src/utils/marketplaceTradePayment";
import { marketplaceAPI } from "../services/marketplace";

type Props = {
  transaction: TradePaymentFields;
  transactionId: string;
  viewerId: number;
  busy: boolean;
  act: (task: () => Promise<unknown>) => Promise<void>;
};

const button = "rounded-full border border-violet-200 px-4 py-2 text-sm font-bold text-violet-700 disabled:opacity-50";

export default function MarketplaceTradePaymentActions({ transaction, transactionId, viewerId, busy, act }: Props) {
  const [reference, setReference] = useState("");
  const actions = tradePaymentActions(transaction, viewerId);
  const paymentId = transaction.paymentPublicId;
  const cash = transaction.paymentProvider === "CASH_ON_DELIVERY";
  return <>
    {actions.createDeposit && <button type="button" className={button} disabled={busy} onClick={() => void act(() => marketplaceAPI.createPayment(transactionId, "DEPOSIT", "BANK_TRANSFER"))}>Chuyển khoản tiền cọc</button>}
    {actions.createFinal && <button type="button" className={button} disabled={busy} onClick={() => void act(() => marketplaceAPI.createPayment(transactionId, "FINAL", "BANK_TRANSFER"))}>Chuyển khoản phần còn lại</button>}
    {actions.createCash && <button type="button" className={button} disabled={busy} onClick={() => void act(() => marketplaceAPI.createPayment(transactionId, "FINAL", "CASH_ON_DELIVERY"))}>Tiền mặt khi nhận xe</button>}
    {paymentId && actions.markSent && <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
      event.preventDefault();
      if (!reference.trim()) return;
      void act(async () => {
        await marketplaceAPI.reportMarketplacePayment(paymentId, reference.trim());
        setReference("");
      });
    }}>
      <label className="text-sm">
        {cash ? "Mã biên nhận tiền mặt" : "Mã giao dịch chuyển khoản"}
        <input className="block rounded-lg border border-violet-200 p-2" required maxLength={160} value={reference} onChange={event => setReference(event.target.value)} />
      </label>
      <button type="submit" className={button} disabled={busy || !reference.trim()}>{cash ? "Báo đã giao tiền" : "Báo đã chuyển khoản"}</button>
    </form>}
    {paymentId && actions.cancel && <button type="button" className={button} disabled={busy} onClick={() => void act(() => marketplaceAPI.cancelMarketplacePayment(paymentId))}>Hủy yêu cầu thanh toán</button>}
    {paymentId && actions.confirm && <button type="button" className={button} disabled={busy} onClick={() => {
      if (window.confirm("Bạn đã đối chiếu và thực nhận khoản tiền này?")) void act(() => marketplaceAPI.confirmMarketplacePayment(paymentId));
    }}>{cash ? "Xác nhận đã nhận tiền mặt" : "Xác nhận đã nhận chuyển khoản"}</button>}
  </>;
}
