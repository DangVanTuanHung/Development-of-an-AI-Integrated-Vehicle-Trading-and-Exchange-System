import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { MarketplaceFilters } from "../../../shared-code/src/utils/marketplaceListingFilters";
import { savedSearchFilters, savedSearchLink, type SavedMarketplaceSearch } from "../../../shared-code/src/utils/marketplaceSavedSearch";
import { marketplaceAPI, type MarketplaceCategory } from "../services/marketplace";

export default function MarketplaceSavedSearches({ filters, categories, provinces }: { filters: MarketplaceFilters; categories: MarketplaceCategory[]; provinces: { value: string; label: string }[] }) {
  const [items, setItems] = useState<SavedMarketplaceSearch[]>([]);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const locked = useRef(false);
  const generation = useRef(0);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    const captured = generation.current;
    const controller = new AbortController();
    void marketplaceAPI.savedSearches(controller.signal).then(value => { if (!controller.signal.aborted && captured === generation.current) setItems(value); }).catch(() => {
      if (!controller.signal.aborted && captured === generation.current) setError("Không tải được tìm kiếm đã lưu.");
    });
    return () => { mounted.current = false; controller.abort(); };
  }, [attempt]);
  const run = async (task: () => Promise<void>) => {
    if (locked.current) return;
    locked.current = true; generation.current++; setBusy(true); setError("");
    try { await task(); }
    catch { if (mounted.current) setError("Không cập nhật được tìm kiếm đã lưu."); }
    finally { locked.current = false; if (mounted.current) setBusy(false); }
  };
  return <details className="mb-6 rounded-xl border border-violet-100 bg-white p-4">
    <summary className="cursor-pointer text-sm font-bold text-violet-700">Tìm kiếm đã lưu</summary>
    {error && <div role="alert"><p className="mt-2 text-sm text-red-700">{error}</p><button type="button" disabled={busy} onClick={() => { setError(""); setAttempt(value => value + 1); }} className="text-sm text-violet-700">Thử tải lại</button></div>}
    <form className="my-3 flex flex-wrap gap-2" onSubmit={event => {
      event.preventDefault();
      void run(async () => {
        const category = categories.find(item => item.slug === filters.category || filters.category === "xe-tai" && item.slug === "xe-thuong-mai");
        await marketplaceAPI.saveSearch(name.trim(), savedSearchFilters(filters, category?.id, provinces.find(item => item.value === filters.province)?.label));
        setName("");
        setItems(await marketplaceAPI.savedSearches());
      });
    }}>
      <input aria-label="Tên tìm kiếm" required maxLength={100} value={name} onChange={event => setName(event.target.value)}
        placeholder="Đặt tên cho bộ lọc hiện tại" className="rounded-lg border p-2 text-sm" />
      <button type="submit" disabled={busy || !name.trim() || items.length >= 20 || Boolean(filters.category && !categories.length)} className="rounded-lg border p-2 text-sm font-bold text-violet-700">Lưu bộ lọc hiện tại</button>
    </form>
    <p className="text-xs text-slate-500" role="status">{items.length}/20 bộ lọc đã lưu</p>
    <ul className="space-y-2">{items.map(item => <li key={item.id} className="flex items-center justify-between gap-3">
      <Link to={savedSearchLink(item, categories)} className="text-sm text-violet-700">{item.name}</Link>
      <button type="button" disabled={busy} aria-label={"Xóa tìm kiếm " + item.name} className="text-sm text-red-700"
        onClick={() => void run(async () => { await marketplaceAPI.removeSearch(item.id); setItems(current => current.filter(value => value.id !== item.id)); })}>Xóa</button>
    </li>)}</ul>
    {!items.length && <p className="text-sm text-slate-500">Chưa có tìm kiếm đã lưu.</p>}
  </details>;
}
