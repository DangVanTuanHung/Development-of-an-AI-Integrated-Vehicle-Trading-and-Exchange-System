import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { marketplaceAPI, formatMarketplacePrice, type MarketplaceListing } from "../services/marketplace";

export default function MarketplaceRecentViews() {
  const [items, setItems] = useState<MarketplaceListing[]>([]);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  const lock = useRef(false);
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    const captured = generation.current;
    const controller = new AbortController();
    void marketplaceAPI.recentViews(controller.signal).then(value => {
      if (!controller.signal.aborted && captured === generation.current) { setItems(value); setError(""); }
    }).catch(() => { if (!controller.signal.aborted) setError("Chưa tải được xe đã xem."); });
    return () => { active.current = false; controller.abort(); };
  }, [attempt]);
  const clear = async () => {
    if (lock.current || !window.confirm("Xóa lịch sử xe đã xem của bạn?")) return;
    lock.current = true; generation.current++; setBusy(true); setError("");
    try { await marketplaceAPI.clearRecentViews(); if (active.current) setItems([]); }
    catch { if (active.current) setError("Chưa xóa được lịch sử. Hãy thử lại."); }
    finally { lock.current = false; if (active.current) setBusy(false); }
  };
  return <details className="mb-4 rounded-xl border bg-white p-4">
    <summary className="cursor-pointer font-bold text-violet-700">Xe đã xem gần đây</summary>
    {error && <div role="alert"><p>{error}</p><button type="button" disabled={busy} onClick={() => setAttempt(value => value + 1)}>Thử lại</button></div>}
    <ul className="my-3 space-y-2">{items.map(item => <li key={item.publicId}><Link to={"/listing/" + item.publicId} className="text-violet-700">{item.title}</Link><span className="ml-3 text-sm">{formatMarketplacePrice(item.price)}</span></li>)}</ul>
    {items.length ? <button type="button" disabled={busy} onClick={() => void clear()} className="text-sm text-red-700">Xóa lịch sử đã xem</button> : <p className="mt-3 text-sm text-slate-500">Chưa có xe đã xem.</p>}
  </details>;
}
