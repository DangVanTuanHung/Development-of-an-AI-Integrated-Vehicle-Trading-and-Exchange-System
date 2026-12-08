import { useState } from "react";
import { tradeLifecycleActions, type MarketplaceTradeDetail } from "../../../shared-code/src/utils/marketplaceTradeDetail";
import { marketplaceAPI } from "../services/marketplace";

type Props = {
  trade: MarketplaceTradeDetail;
  viewerId?: number;
  busy: boolean;
  run: (task: () => Promise<MarketplaceTradeDetail>) => Promise<void>;
};

const button = "rounded-lg border border-violet-200 px-3 py-2 text-sm font-semibold text-violet-700 disabled:opacity-50";

export default function MarketplaceTradeDecisions({ trade, viewerId, busy, run }: Props) {
  const [operation, setOperation] = useState<"cancel" | "dispute" | null>(null);
  const [note, setNote] = useState("");
  const actions = tradeLifecycleActions(trade, viewerId);
  const respond = (action: "approve" | "reject" | "withdraw", question: string) => {
    if (window.confirm(question)) void run(() => marketplaceAPI.respondToTradeCancellation(trade.publicId, action));
  };
  const submit = async () => {
    const description = note.trim();
    if (!description) return;
    await run(async () => {
      const updated = operation === "cancel"
        ? await marketplaceAPI.requestTradeCancellation(trade.publicId, description)
        : await marketplaceAPI.openTradeDispute(trade.publicId, description);
      setOperation(null);
      setNote("");
      return updated;
    });
  };
  const begin = (next: "cancel" | "dispute") => {
    setOperation(next);
    setNote("");
  };
  return <div className="space-y-3">
    {trade.status === "CANCELLATION_REQUESTED" && trade.cancellationReason && <p className="break-words text-sm">Lý do yêu cầu hủy — {trade.cancellationReason}</p>}
    <div className="flex flex-wrap gap-2">
      {actions.requestCancellation && <button type="button" className={button} disabled={busy} onClick={() => begin("cancel")}>Yêu cầu hủy</button>}
      {actions.openDispute && <button type="button" className={button} disabled={busy} onClick={() => begin("dispute")}>Mở tranh chấp</button>}
      {actions.respondCancellation && <>
        <button type="button" className={button} disabled={busy} onClick={() => respond("approve", "Đồng ý hủy giao dịch và hoàn lại toàn bộ số tiền đã nhận?")}>Đồng ý hủy</button>
        <button type="button" className={button} disabled={busy} onClick={() => respond("reject", "Từ chối yêu cầu hủy và tiếp tục giao dịch?")}>Từ chối hủy</button>
      </>}
      {actions.withdrawCancellation && <button type="button" className={button} disabled={busy} onClick={() => respond("withdraw", "Rút yêu cầu hủy giao dịch?")}>Rút yêu cầu hủy</button>}
    </div>
    {((operation === "cancel" && actions.requestCancellation) || (operation === "dispute" && actions.openDispute)) &&
      <form className="space-y-2" onSubmit={event => { event.preventDefault(); void submit(); }}>
        <label className="block text-sm">
          {operation === "cancel" ? "Lý do đề nghị hủy" : "Mô tả tranh chấp"}
          <textarea className="mt-1 block w-full rounded-lg border border-violet-200 p-2" rows={3} required maxLength={2000}
            value={note} onChange={event => setNote(event.target.value)} />
        </label>
        <button className={button} disabled={busy || !note.trim()} type="submit">{operation === "cancel" ? "Gửi yêu cầu hủy" : "Gửi tranh chấp"}</button>
        <button className={button} disabled={busy} type="button" onClick={() => setOperation(null)}>Quay lại</button>
      </form>}
  </div>;
}
