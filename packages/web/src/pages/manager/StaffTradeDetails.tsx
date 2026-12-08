import { useEffect, useState } from "react";
import type { MarketplaceTradeDetail } from "../../../../shared-code/src/utils/marketplaceTradeDetail";
import MarketplaceTradeEvidence from "../../components/MarketplaceTradeEvidence";
import MarketplaceTradeHistory from "../../components/MarketplaceTradeHistory";
import { marketplaceAPI } from "../../services/marketplace";

export default function StaffTradeDetails({ id }: { id: string }) {
  const [trade, setTrade] = useState<MarketplaceTradeDetail | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setTrade(null);
    setError("");
    void marketplaceAPI.tradeDetail(id, controller.signal).then(data => {
      if (!controller.signal.aborted) setTrade(data);
    }).catch(() => {
      if (!controller.signal.aborted) setError("Không thể tải hồ sơ giao dịch.");
    });
    return () => controller.abort();
  }, [id, retry]);

  if (error) return <div className="space-y-2"><p role="alert" className="text-sm text-red-700">{error}</p>
    <button className="text-sm font-bold text-violet-700" type="button" onClick={() => setRetry(value => value + 1)}>Thử lại</button></div>;
  if (!trade) return <p role="status" className="text-sm text-slate-500">Đang tải hồ sơ giao dịch...</p>;
  return <div className="space-y-4">
    <MarketplaceTradeEvidence transactionId={trade.publicId} evidence={trade.evidence ?? []} />
    <MarketplaceTradeHistory trade={trade} />
  </div>;
}
