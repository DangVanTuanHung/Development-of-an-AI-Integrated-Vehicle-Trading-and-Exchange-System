import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Car, Plus } from "lucide-react";
import { marketplaceAPI, formatMarketplacePrice, resolveMarketplaceMediaUrl, type MarketplaceListing } from "../../services/marketplace";

import { listingNeedsAttention, listingStatusInfo } from "../../services/listingStatus";

export default function ManagerProductsPage() {
  const management=useLocation().pathname.startsWith("/manager");
  const [listings, setListings] = useState<MarketplaceListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [publishing, setPublishing] = useState<string | null>(null);
  const [filter, setFilter] = useState("ALL");
  const attention = listings.filter(item => listingNeedsAttention(item.status));
  const visibleListings = listings.filter(item => filter === "ALL" || (filter === "ATTENTION" ? listingNeedsAttention(item.status) : item.status === filter));
  const load = async (silent = false) => {
    if (!silent) setLoading(true); setError("");
    try { setListings(await marketplaceAPI.ownListings()); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Không thể tải tin đăng."); }
    finally { setLoading(false); }
  };
  useEffect(() => {
    void load();
    const refresh = () => { void load(true); };
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, []);
  useEffect(() => {
    if (!loading && !error) window.dispatchEvent(new CustomEvent("marketplace-listings-updated", { detail: listings }));
  }, [listings, loading, error]);
  const publish = async (id: string) => {
    setPublishing(id); setError("");
    try {
      const updated = await marketplaceAPI.publishListing(id);
      setListings(current => current.map(item => item.publicId === id ? updated : item));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không thể đăng tin."); }
    finally { setPublishing(null); }
  };
  return <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div><h2 className="text-2xl font-bold">Tin bán xe của tôi</h2><p className="mt-2 text-sm text-slate-500">Đăng xe với ảnh, giá và thông tin của bạn. Tin chỉ hiển thị sau khi được kiểm duyệt.</p></div>
      <Link to={management ? "/manager/products/new" : "/sell"} className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-3 font-bold text-white"><Plus size={18} />Đăng tin bán xe</Link>
    </div>
    {!loading && !error && listings.length > 0 && <section aria-label="Trạng thái tin đăng" className="space-y-4 rounded-2xl border border-violet-100 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-lg font-bold">Trạng thái tin đăng của bạn</h3><button onClick={() => void load(true)} className="text-sm font-semibold text-violet-700">Cập nhật trạng thái</button></div>
      <p className="text-sm text-slate-600">Số trên menu “Tin của tôi” là {attention.length} tin cần theo dõi (nháp, chờ duyệt, từ chối hoặc đình chỉ), không phải số thông báo chưa đọc. Trạng thái tự cập nhật mỗi 30 giây.</p>
      {attention.length > 0 ? <ul className="space-y-2">{attention.map(item => {
        const info = listingStatusInfo(item.status);
        return <li key={item.publicId} className={`rounded-xl p-3 ${info.tone}`}>
          <a href={`#listing-${item.publicId}`} onClick={() => setFilter("ALL")} className="font-bold underline underline-offset-2">{item.title} · #{item.id}</a>
          <p className="mt-1 text-sm font-semibold">{info.label}</p><p className="mt-1 text-sm">{info.message}</p>
          {item.moderationNote && ["REJECTED", "SUSPENDED"].includes(item.status) && <p className="mt-1 text-sm">Lý do: {item.moderationNote}</p>}
        </li>;
      })}</ul> : <p className="text-sm text-emerald-700">Không có tin đang chờ duyệt hoặc cần xử lý. Xem trạng thái từng xe bên dưới.</p>}
      <div className="flex flex-wrap gap-2" aria-label="Lọc trạng thái">
        {[["ALL", "Tất cả"], ["ATTENTION", "Cần theo dõi"], ["PENDING_REVIEW", "Chờ duyệt"], ["PUBLISHED", "Đã duyệt · Đang công khai"], ["REJECTED", "Bị từ chối"], ["DRAFT", "Bản nháp"]].map(([value, label]) => <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)} className={`rounded-full px-3 py-2 text-sm font-semibold ${filter === value ? "bg-violet-600 text-white" : "bg-slate-100 text-slate-700"}`}>{label} ({listings.filter(item => value === "ALL" || (value === "ATTENTION" ? listingNeedsAttention(item.status) : item.status === value)).length})</button>)}
      </div>
    </section>}
    {error && <div role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">{error}<button onClick={() => void load()} className="ml-4 underline">Tải lại</button></div>}
    {loading ? <p className="p-8 text-slate-500">Đang tải tin đăng...</p> : !listings.length && !error ? <div className="rounded-2xl border border-dashed bg-white p-12 text-center text-slate-500">Bạn chưa có tin bán xe. Chọn “Đăng tin bán xe” để tạo tin đầu tiên.</div> : <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
      {!visibleListings.length && listings.length > 0 && <p className="col-span-full rounded-xl bg-white p-6 text-slate-500">Không có tin thuộc trạng thái này.</p>}
      {visibleListings.map(item => <article id={`listing-${item.publicId}`} key={item.publicId} className="scroll-mt-28 overflow-hidden rounded-2xl border border-violet-100 bg-white">
        <Link to={`/listing/${item.publicId}`} className="block h-56 bg-violet-50">
          {item.imageUrl ? /\.(mp4|webm)$/i.test(item.imageUrl) ? <video src={resolveMarketplaceMediaUrl(item.imageUrl)} muted playsInline className="h-full w-full object-cover" /> : <img src={resolveMarketplaceMediaUrl(item.imageUrl)} alt={item.title} className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center"><Car className="text-violet-300" size={48} /></div>}
        </Link>
        <div className="space-y-3 p-5">
          <div className={`rounded-xl p-3 ${listingStatusInfo(item.status).tone}`}><p className="text-sm font-bold">{listingStatusInfo(item.status).label}</p><p className="mt-1 text-sm">{listingStatusInfo(item.status).message}</p></div>
          <p className="text-xs text-slate-500">Mã tin #{item.id}</p>
          {item.moderationNote && ["REJECTED", "SUSPENDED"].includes(item.status) && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Lý do: {item.moderationNote}</p>}
          <h3 className="text-lg font-bold"><Link to={`/listing/${item.publicId}`}>{item.title}</Link></h3>
          <p className="text-xl font-bold text-violet-700">{formatMarketplacePrice(item.price)}</p>
          <p className="text-sm text-slate-500">{[item.district, item.province].filter(Boolean).join(", ")}</p>
          <p className="text-sm text-slate-500">Đăng bởi {item.sellerName}</p>
          <div className="flex flex-wrap gap-3 border-t pt-3"><Link to={`/listing/${item.publicId}`} className="font-semibold text-violet-700">{item.status === "PUBLISHED" ? "Xem tin công khai" : ["RESERVED", "SOLD", "EXCHANGED"].includes(item.status) ? "Xem chi tiết" : "Xem trước tin"}</Link>
            {["DRAFT","REJECTED"].includes(item.status) && <button disabled={publishing !== null} onClick={() => void publish(item.publicId)} className="font-semibold text-violet-700 disabled:opacity-50">{publishing === item.publicId ? "Đang gửi..." : "Gửi duyệt"}</button>}
            {["DRAFT","REJECTED","PUBLISHED","PENDING_REVIEW"].includes(item.status) && <Link to={management ? `/manager/products/${item.publicId}/edit` : `/sell/${item.publicId}/edit`} className="font-semibold text-violet-700">Sửa tin</Link>}
            {["DRAFT","REJECTED","PUBLISHED","PENDING_REVIEW"].includes(item.status) && <button disabled={publishing!==null} onClick={async()=>{setPublishing(item.publicId);try {await marketplaceAPI.withdrawListing(item.publicId);await load();}catch(e){setError(e instanceof Error?e.message:"Không thể gỡ tin");}finally{setPublishing(null);}}} className="font-semibold text-slate-500">Gỡ tin</button>}
          </div>
        </div>
      </article>)}
    </div>}
  </div>;
}
