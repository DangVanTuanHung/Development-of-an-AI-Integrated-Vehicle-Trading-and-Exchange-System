import { useRef, useState } from "react";
import type { TradeEvidence } from "../../../shared-code/src/utils/marketplaceTradeDetail";
import { marketplaceAPI } from "../services/marketplace";

export default function MarketplaceTradeEvidence({ transactionId, evidence }: { transactionId: string; evidence: TradeEvidence[] }) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const locked = useRef(false);
  const download = async (item: TradeEvidence) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(item.publicId);
    setError("");
    try {
      const blob = await marketplaceAPI.downloadTradeEvidence(transactionId, item.publicId);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = item.fileName;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError("Không thể tải tệp bằng chứng. Hãy thử lại.");
    } finally {
      setBusy("");
      locked.current = false;
    }
  };
  return <section className="space-y-2">
    <h4 className="font-bold">Bằng chứng giao dịch</h4>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {evidence.length ? <ul className="space-y-2">
      {evidence.map(item => <li key={item.publicId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-3 text-sm">
        <span className="break-all">{item.fileName} · {Math.max(1, Math.ceil(item.size / 1024))} KB</span>
        <button type="button" className="font-semibold text-violet-700 disabled:opacity-50" disabled={!!busy}
          onClick={() => void download(item)}>{busy === item.publicId ? "Đang tải" : "Tải tệp"}</button>
      </li>)}
    </ul> : <p className="text-sm text-slate-600">Chưa có tệp bằng chứng.</p>}
  </section>;
}
