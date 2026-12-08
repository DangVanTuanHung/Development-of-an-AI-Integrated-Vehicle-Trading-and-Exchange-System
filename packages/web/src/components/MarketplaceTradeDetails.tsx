import { useEffect, useRef, useState } from "react";
import { isAxiosError } from "axios";
import type { MarketplaceTradeDetail } from "../../../shared-code/src/utils/marketplaceTradeDetail";
import { marketplaceAPI } from "../services/marketplace";
import MarketplaceTradeDecisions from "./MarketplaceTradeDecisions";
import MarketplaceTradeHistory from "./MarketplaceTradeHistory";
import MarketplaceTradeEvidence from "./MarketplaceTradeEvidence";
import MarketplaceTradeRefunds from "./MarketplaceTradeRefunds";

function failure(cause: unknown) {
  if (isAxiosError<{ message?: string }>(cause) && cause.response?.data?.message) {
    return cause.response.data.message;
  }
  return "Không thể tải hoặc cập nhật chi tiết giao dịch. Hãy thử lại.";
}

type Props = {
  id: string;
  viewerId?: number;
  busy: boolean;
  onChange: () => Promise<void>;
};

export default function MarketplaceTradeDetails({ id, viewerId, busy, onChange }: Props) {
  const [detail, setDetail] = useState<MarketplaceTradeDetail | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(0);
  const section = useRef<HTMLElement>(null);
  const locked = useRef(false);

  useEffect(() => {
    if (typeof section.current?.scrollIntoView === "function") section.current.scrollIntoView({ block: "nearest" });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    void marketplaceAPI.tradeDetail(id, controller.signal).then(value => {
      if (!controller.signal.aborted) setDetail(value);
    }).catch(cause => {
      if (!controller.signal.aborted) setError(failure(cause));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [id, revision]);

  const run = async (task: () => Promise<MarketplaceTradeDetail>) => {
    if (locked.current || busy) return;
    locked.current = true;
    setSaving(true);
    setError("");
    try {
      setDetail(await task());
      await onChange();
    } catch (cause) {
      setError(failure(cause));
    } finally {
      locked.current = false;
      setSaving(false);
    }
  };

  return <section ref={section} aria-label="Chi tiết giao dịch" className="mt-4 space-y-4 rounded-xl border border-violet-100 p-4">
    <button type="button" className="text-sm font-semibold text-violet-700 disabled:opacity-50" disabled={loading || saving} onClick={() => setRevision(value => value + 1)}>Làm mới chi tiết</button>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {loading && <p role="status" className="text-sm text-slate-600">Đang tải chi tiết giao dịch...</p>}
    {detail && <>
      <MarketplaceTradeDecisions trade={detail} viewerId={viewerId} busy={busy || saving || loading} run={run} />
      <MarketplaceTradeRefunds trade={detail} viewerId={viewerId} busy={busy || saving || loading} run={run} />
      <MarketplaceTradeEvidence transactionId={detail.publicId} evidence={detail.evidence ?? []} />
      {detail.status === "DISPUTED" && (viewerId === detail.buyerId || viewerId === detail.sellerId) && (detail.evidence?.length ?? 0) < 8 &&
        <label className="block text-sm font-semibold">Bổ sung bằng chứng tranh chấp
          <input className="mt-1 block w-full" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={busy || saving || loading}
            onChange={event => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void run(async () => {
                await marketplaceAPI.uploadHandoverEvidence(detail.publicId, file);
                return marketplaceAPI.tradeDetail(detail.publicId);
              });
            }} />
        </label>}
      <MarketplaceTradeHistory trade={detail} />
    </>}
  </section>;
}
