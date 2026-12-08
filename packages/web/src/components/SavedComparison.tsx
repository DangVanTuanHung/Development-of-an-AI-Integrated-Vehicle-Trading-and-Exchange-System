import { useEffect, useRef, useState } from "react";
import { apiClient } from "@ebike/shared-code/api";
import type { MarketplaceListing } from "../services/marketplace";
import { useListingComparison } from "./ListingComparisonSelection";

export default function SavedComparison({ onRestore, disabled = false }: { disabled?: boolean; onRestore: (items: MarketplaceListing[]) => void }) {
  const { selected } = useListingComparison();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const lock = useRef(false);
  const active = useRef(false);
  const version = selected.map(item => item.publicId).join(",");
  const current = useRef(version); current.current = version;
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const run = async (restore: boolean) => {
    if (lock.current || disabled) return;
    lock.current = true; setBusy(true); setNotice(""); setError("");
    const captured = version;
    try {
      if (restore) {
        const { data: ids } = await apiClient.get<string[]>("/marketplace/discovery/comparison");
        const items = await Promise.all(ids.map(id => apiClient.get<MarketplaceListing>("/marketplace/listings/" + id).then(response => response.data)));
        if (active.current && current.current === captured) { onRestore(items); setNotice(items.length ? "Đã mở danh sách so sánh đã lưu." : "Chưa có xe còn hiển thị trong danh sách đã lưu."); }
      } else {
        await apiClient.post("/marketplace/discovery/comparison", { ids: selected.map(item => item.publicId) });
        if (active.current) setNotice("Đã lưu danh sách so sánh vào tài khoản.");
      }
    } catch { if (active.current) setError("Chưa cập nhật được danh sách so sánh. Bạn có thể thử lại."); }
    finally { lock.current = false; if (active.current) setBusy(false); }
  };
  return <div className="my-4 rounded-xl border bg-white p-4">
    <div className="flex flex-wrap gap-3">
      <button type="button" className="compare-secondary" disabled={busy || disabled} onClick={() => void run(false)}>Lưu danh sách vào tài khoản</button>
      <button type="button" className="compare-secondary" disabled={busy || disabled} onClick={() => void run(true)}>Mở danh sách đã lưu</button>
    </div>
    {notice && <p role="status" className="mt-2 text-sm text-emerald-700">{notice}</p>}
    {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
  </div>;
}
