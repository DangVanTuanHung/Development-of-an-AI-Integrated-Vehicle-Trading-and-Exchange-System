import { createContext, type MouseEvent, type PropsWithChildren, useContext, useEffect, useState } from "react";
import { useAuth } from "@ebike/shared-code/hooks";
import { Check, GitCompareArrows, Plus, X } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { type MarketplaceListing, resolveMarketplaceMediaUrl } from "../services/marketplace";
import { comparisonUrl, isListingId } from "../services/listingComparison";
import "../styles/listing-comparison.css";

type SelectedListing = Pick<MarketplaceListing, "publicId" | "title" | "imageUrl">;
const storageKey = "motionx-listing-comparison-v1";
function readSelection(key: string): SelectedListing[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(key) || "[]");
    if (!Array.isArray(data)) return [];
    const seen = new Set<string>();
    return data.filter((item): item is SelectedListing => {
      if (!item || !isListingId(item.publicId) || typeof item.title !== "string" || seen.has(item.publicId)) return false;
      seen.add(item.publicId);
      return item.imageUrl == null || typeof item.imageUrl === "string";
    }).slice(0, 3);
  } catch { return []; }
}
const SelectionContext = createContext<{
  selected: SelectedListing[]; message: string;
  toggle: (listing: SelectedListing) => void; remove: (id: string) => void;
  replace: (items: SelectedListing[]) => void; clear: () => void;
} | null>(null);

export function ListingComparisonProvider({ children }: PropsWithChildren) {
  const { user, isAuthenticated } = useAuth();
  const key = storageKey + ":" + (isAuthenticated ? String(user?.id || "pending") : "guest");
  const [selection, setSelection] = useState(() => ({ key, items: readSelection(key) }));
  const selected = selection.key === key ? selection.items : readSelection(key);
  const setSelected = (items: SelectedListing[]) => setSelection({ key, items });
  useEffect(() => {
    const sync = (event: StorageEvent) => { if (event.key === key || event.key === null) setSelection({ key, items: readSelection(key) }); };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [key]);
  const [message, setMessage] = useState("");
  const replace = (items: SelectedListing[]) => {
    const next = items.slice(0, 3).map(({ publicId, title, imageUrl }) => ({ publicId, title, imageUrl }));
    setSelected(next); setMessage("");
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Selection still works in this tab. */ }
  };
  const remove = (id: string) => replace(selected.filter(item => item.publicId !== id));
  const toggle = (listing: SelectedListing) => {
    if (selected.some(item => item.publicId === listing.publicId)) { remove(listing.publicId); return; }
    if (selected.length === 3) { setMessage("Bạn đã chọn đủ 3 xe. Bỏ một xe trước khi thêm xe khác."); return; }
    replace([...selected, listing]);
  };
  return <SelectionContext.Provider value={{ selected, message, toggle, remove, replace, clear: () => replace([]) }}>{children}</SelectionContext.Provider>;
}
export function useListingComparison() {
  const value = useContext(SelectionContext);
  if (!value) throw new Error("ListingComparisonProvider is missing");
  return value;
}
export function ListingCompareButton({ listing, className = "" }: { listing: MarketplaceListing; className?: string }) {
  const { selected, toggle } = useListingComparison();
  const checked = selected.some(item => item.publicId === listing.publicId);
  const click = (event: MouseEvent<HTMLButtonElement>) => { event.preventDefault(); event.stopPropagation(); toggle(listing); };
  return <button type="button" aria-label={(checked ? "Bỏ so sánh " : "So sánh ") + listing.title} aria-pressed={checked}
    onClick={click} className={"listing-compare-toggle " + (checked ? "is-selected " : "") + className}>
    {checked ? <Check size={16} /> : <GitCompareArrows size={16} />}{checked ? "Đã chọn" : "So sánh"}
  </button>;
}
export function ListingComparisonTray() {
  const { selected, message, remove, clear } = useListingComparison();
  const location = useLocation();
  if (!selected.length || location.pathname === "/compare-listings") return null;
  return <aside className="listing-compare-tray" aria-label="Các xe đã chọn để so sánh">
    <div className="listing-compare-tray__top"><strong><GitCompareArrows size={18} /> So sánh phương tiện <span>{selected.length}/3</span></strong>
      <button type="button" onClick={clear} className="compare-text-button">Bỏ tất cả</button></div>
    <div className="listing-compare-tray__body">
      <div className="listing-compare-tray__items">{selected.map(item => <div key={item.publicId} className="listing-compare-tray__item">
        {item.imageUrl && !/\.(mp4|webm)(?:\?|$)/i.test(item.imageUrl) ? <img src={resolveMarketplaceMediaUrl(item.imageUrl)} alt="" /> : <GitCompareArrows size={24} />}
        <span title={item.title}>{item.title}</span><button type="button" aria-label={"Bỏ " + item.title + " khỏi so sánh"} onClick={() => remove(item.publicId)}><X size={16} /></button>
      </div>)}
        {selected.length < 3 && <Link to="/products" className="listing-compare-tray__add"><Plus size={17} />Chọn thêm xe</Link>}
      </div>
      {selected.length >= 2 ? <Link to={comparisonUrl(selected.map(item => item.publicId))} className="compare-primary"><GitCompareArrows size={18} />So sánh ngay</Link>
        : <button type="button" disabled className="compare-primary">Chọn thêm 1 xe</button>}
    </div>
    <p role="status" aria-live="polite" className="listing-compare-tray__message">{message || "Chọn 2–3 tin đăng để đối chiếu thông số và nhận tư vấn AI."}</p>
  </aside>;
}
