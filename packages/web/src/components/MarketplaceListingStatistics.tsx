import { useEffect, useState } from "react";
import type { ListingManagementStatistics } from "../../../shared-code/src/utils/marketplaceListingManagement";
import { formatMarketplacePrice, marketplaceAPI } from "../services/marketplace";

export default function MarketplaceListingStatistics({ id }: { id: string }) {
  const [stats, setStats] = useState<ListingManagementStatistics | null>(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [limit, setLimit] = useState(5);
  useEffect(() => {
    const controller = new AbortController();
    setStats(null); setError("");
    void marketplaceAPI.listingStatistics(id, controller.signal).then(result => {
      if (!controller.signal.aborted) setStats(result);
    }).catch(() => {
      if (!controller.signal.aborted) setError("Không tải được thống kê tin đăng.");
    });
    return () => controller.abort();
  }, [id, reload]);

  return <section className="space-y-3 rounded-xl bg-violet-50 p-4">
    <h4 className="text-sm font-bold">Thống kê tin đăng</h4>
    {error && <p role="alert" className="text-sm text-red-700">{error}{" "}<button type="button" className="font-semibold underline" onClick={() => setReload(value => value + 1)}>Thử lại</button></p>}
    {!stats && !error && <p role="status" className="text-sm">Đang tải thống kê...</p>}
    {stats && <>
      <dl className="grid grid-cols-2 gap-2 text-sm">
        {[["Lượt xem", stats.viewCount], ["Yêu thích", stats.favoriteCount], ["Liên hệ", stats.contactCount], ["Đề nghị", stats.offerCount]].map(([label, count]) =>
          <div key={label} className="rounded-lg bg-white p-2"><dt>{label}</dt><dd className="font-bold">{count}</dd></div>
        )}
      </dl>
      {stats.expiresAt && <p className="text-sm">Hạn hiển thị · {new Date(stats.expiresAt).toLocaleString("vi-VN")}</p>}
      <h5 className="text-sm font-bold">Lịch sử giá</h5>
      {stats.priceHistory.length ? <ul className="space-y-2 text-sm">{stats.priceHistory.slice(0, limit).map((change, index) =>
        <li key={change.createdAt + index}>
          {new Date(change.createdAt).toLocaleDateString("vi-VN")} · {change.previousPrice != null && <>{formatMarketplacePrice(change.previousPrice)} → </>}{formatMarketplacePrice(change.price)}
        </li>
      )}</ul> : <p className="text-sm">Chưa có lịch sử giá.</p>}
      {stats.priceHistory.length > limit && <button type="button" className="text-sm font-semibold text-violet-700" onClick={() => setLimit(value => value + 5)}>Xem thêm thay đổi giá</button>}
    </>}
  </section>;
}
