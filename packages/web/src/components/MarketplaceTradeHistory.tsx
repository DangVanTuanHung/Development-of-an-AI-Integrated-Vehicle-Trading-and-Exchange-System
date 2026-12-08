import { tradeDisputeLabel, tradeEventLabel, type MarketplaceTradeDetail } from "../../../shared-code/src/utils/marketplaceTradeDetail";
import { marketplaceTransactionStatusLabel } from "../../../shared-code/src/utils/marketplaceStatus";

export default function MarketplaceTradeHistory({ trade }: { trade: MarketplaceTradeDetail }) {
  return <>
    <h4 className="font-bold">Lịch sử giao dịch</h4>
    {trade.history.length ? <ol className="space-y-2">
      {trade.history.map(event => <li key={event.id} className="rounded-lg bg-slate-50 p-3 text-sm">
        <p className="font-semibold">{tradeEventLabel(event.type)}</p>
        <p className="text-slate-600">{event.actor || "Hệ thống"} · {new Date(event.createdAt).toLocaleString("vi-VN")}</p>
        {event.fromStatus !== event.toStatus && <p>{marketplaceTransactionStatusLabel(event.toStatus)}</p>}
        {event.note && <p className="whitespace-pre-wrap break-words">{event.note}</p>}
      </li>)}
    </ol> : <p className="text-sm text-slate-600">Chưa có sự kiện giao dịch.</p>}
    {trade.disputes.length > 0 && <>
      <h4 className="font-bold">Tranh chấp</h4>
      <ul className="space-y-2">
        {trade.disputes.map(dispute => <li key={dispute.publicId} className="rounded-lg bg-amber-50 p-3 text-sm">
          <p className="font-semibold">{tradeDisputeLabel(dispute.status)} · {new Date(dispute.createdAt).toLocaleString("vi-VN")}</p>
          <p className="whitespace-pre-wrap break-words">{dispute.description}</p>
          {dispute.resolution && <p className="mt-1 whitespace-pre-wrap break-words">Kết quả xử lý — {dispute.resolution}</p>}
        </li>)}
      </ul>
    </>}
  </>;
}
