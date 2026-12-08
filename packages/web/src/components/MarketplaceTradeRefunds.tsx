import { useState } from "react";
import { tradeLifecycleActions, tradeRefundLabel, type MarketplaceTradeDetail } from "../../../shared-code/src/utils/marketplaceTradeDetail";
import { formatMarketplacePrice, marketplaceAPI } from "../services/marketplace";

type Props = {
  trade: MarketplaceTradeDetail;
  viewerId?: number;
  busy: boolean;
  run: (task: () => Promise<MarketplaceTradeDetail>) => Promise<void>;
};

const button = "rounded-lg border border-violet-200 px-3 py-2 text-sm font-semibold text-violet-700 disabled:opacity-50";

export default function MarketplaceTradeRefunds({ trade, viewerId, busy, run }: Props) {
  const [references, setReferences] = useState<Record<string, string>>({});
  const actions = tradeLifecycleActions(trade, viewerId);
  if (!trade.refunds.length) return null;
  return <section className="space-y-2">
    <h4 className="font-bold">Khoản hoàn tiền</h4>
    {trade.refunds.map(refund => {
      const reference = references[refund.publicId] || "";
      return <article key={refund.publicId} className="space-y-2 rounded-lg bg-slate-50 p-3 text-sm">
        <p><strong>{formatMarketplacePrice(refund.amount)}</strong> · {tradeRefundLabel(refund.status)}</p>
        <p>Thanh toán {refund.paymentReference}</p>
        {refund.transferReference && <p>Mã chuyển hoàn — {refund.transferReference}</p>}
        {refund.reason && <p className="break-words">{refund.reason}</p>}
        {actions.sendRefund && refund.status === "APPROVED" && <form className="space-y-2" onSubmit={event => {
          event.preventDefault();
          if (!reference.trim()) return;
          void run(() => marketplaceAPI.sendTradeRefund(trade.publicId, refund.publicId, reference.trim()));
        }}>
          <label className="block">
            Mã chuyển hoàn
            <input className="ml-2 rounded-lg border border-violet-200 p-2" maxLength={160} required value={reference}
              onChange={event => setReferences(current => ({ ...current, [refund.publicId]: event.target.value }))} />
          </label>
          <button className={button} type="submit" disabled={busy || !reference.trim()}>Báo đã gửi tiền hoàn</button>
        </form>}
        {actions.receiveRefund && refund.status === "PROCESSING" && <button type="button" className={button} disabled={busy} onClick={() => {
          if (window.confirm("Bạn đã thực nhận khoản tiền hoàn này?")) void run(() => marketplaceAPI.confirmTradeRefund(trade.publicId, refund.publicId));
        }}>Xác nhận đã nhận tiền hoàn</button>}
      </article>;
    })}
  </section>;
}
