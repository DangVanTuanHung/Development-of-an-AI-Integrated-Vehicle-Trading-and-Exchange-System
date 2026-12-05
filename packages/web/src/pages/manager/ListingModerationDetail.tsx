import { useEffect, useState } from "react";
import { marketplaceAPI, formatMarketplacePrice, resolveMarketplaceMediaUrl, type MarketplaceListing } from "../../services/marketplace";
import { listingStatusInfo } from "../../services/listingStatus";

const values: Record<string, string> = {
  NEW: "Mới", LIKE_NEW: "Như mới", USED: "Đã sử dụng", RESTORED: "Đã phục hồi", DAMAGED: "Cần sửa chữa",
  SALE: "Bán", EXCHANGE: "Trao đổi", SALE_OR_EXCHANGE: "Bán hoặc trao đổi",
  GASOLINE: "Xăng", DIESEL: "Dầu diesel", ELECTRIC: "Điện", HYBRID: "Hybrid", OTHER: "Khác",
  AUTOMATIC: "Tự động", MANUAL: "Số sàn / số cơ", CVT: "Vô cấp (CVT)", SINGLE_SPEED: "Một cấp"
};
const show = (value: unknown, unit = "") => value == null || value === "" ? "Chưa cung cấp" : `${typeof value === "number" ? value.toLocaleString("vi-VN") : values[String(value)] || String(value)}${unit}`;
const date = (value?: string) => value ? new Date(value).toLocaleString("vi-VN") : "Chưa công khai";
const isVideo = (url: string) => /\.(mp4|webm)(?:[?#]|$)/i.test(url);
function Fields({ title, fields }: { title: string; fields: Array<[string, string]> }) {
  return <section className="rounded-xl border border-slate-200 p-4"><h4 className="mb-3 font-bold">{title}</h4><dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">{fields.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-xs text-slate-500">{label}</dt><dd className={`mt-1 break-words text-sm font-medium ${value === "Chưa cung cấp" ? "text-amber-700" : "text-slate-800"}`}>{value}</dd></div>)}</dl></section>;
}
export default function ListingModerationDetail({ publicId, categoryName, sellerUsername, images }: { publicId: string; categoryName?: string; sellerUsername?: string; images?: string[] }) {
  const [listing, setListing] = useState<MarketplaceListing | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [active, setActive] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setListing(null); setError(""); setActive(0);
    marketplaceAPI.detail(publicId).then(data => { if (!cancelled) setListing(data); }).catch(() => { if (!cancelled) setError("Không thể tải đầy đủ thông tin tin đăng. Hãy thử lại trước khi quyết định duyệt."); });
    return () => { cancelled = true; };
  }, [publicId, attempt]);
  if (error) return <div role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">{error}<button className="ml-3 underline" onClick={() => setAttempt(value => value + 1)}>Thử lại</button></div>;
  if (!listing) return <p role="status" className="p-4 text-slate-500">Đang tải đầy đủ thông tin xe...</p>;
  // The moderation queue includes all submitted media, including media not publicly approved yet.
  const gallery = [...new Set([...(images || []), ...listing.images, ...(listing.imageUrl ? [listing.imageUrl] : [])])];
  const current = gallery[active] || gallery[0];
  const status = listingStatusInfo(listing.status);
  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h4 className="text-lg font-bold">{listing.title}</h4><p className="mt-1 text-xs text-slate-500">Mã tin #{listing.id} · {listing.publicId}</p></div><a href={`/listing/${publicId}`} target="_blank" rel="noreferrer" className="rounded-xl border border-violet-200 px-4 py-2 text-sm font-semibold text-violet-700">Mở trang tin ↗</a></div>
    <div className={`rounded-xl p-3 text-sm ${status.tone}`}><b>{status.label}</b><p className="mt-1">{status.message}</p></div>
    <div className="grid gap-5 xl:grid-cols-2">
      <section className="min-w-0 space-y-3"><h4 className="font-bold">Ảnh / video người bán gửi ({gallery.length})</h4>
        {current ? <><div className="overflow-hidden rounded-xl border bg-slate-50">{isVideo(current) ? <video key={current} controls preload="metadata" src={resolveMarketplaceMediaUrl(current)} className="aspect-[4/3] w-full object-contain" /> : <a href={resolveMarketplaceMediaUrl(current)} target="_blank" rel="noreferrer" title="Mở ảnh gốc"><img src={resolveMarketplaceMediaUrl(current)} alt={`${listing.title} — ảnh ${active + 1}`} className="aspect-[4/3] w-full object-contain" /></a>}</div>
        <div className="flex gap-2 overflow-x-auto pb-2">{gallery.map((url, index) => <button key={url} type="button" aria-label={`Xem ${isVideo(url) ? "video" : "ảnh"} ${index + 1}`} aria-pressed={active === index} onClick={() => setActive(index)} className={`h-20 w-24 shrink-0 overflow-hidden rounded-lg border-2 ${active === index ? "border-violet-600" : "border-slate-200"}`}>{isVideo(url) ? <span className="text-xs font-bold">Video {index + 1}</span> : <img src={resolveMarketplaceMediaUrl(url)} alt="" className="h-full w-full object-contain" />}</button>)}</div><p className="text-xs text-slate-500">Chọn ảnh thu nhỏ để xem. Bấm ảnh lớn để mở ảnh gốc.</p></> : <p className="rounded-xl bg-amber-50 p-4 text-amber-800">Chưa có ảnh hoặc video để đối chiếu.</p>}
      </section>
      <div className="space-y-4"><Fields title="Thông tin tin đăng và giá" fields={[
        ["Danh mục", show(categoryName)], ["Hình thức", show(listing.listingType)], ["Giá bán", formatMarketplacePrice(listing.price)], ["Tình trạng xe", show(listing.condition)],
        ["Thương lượng giá", listing.negotiable ? "Có" : "Không"], ["Chấp nhận trao đổi", listing.exchangeAllowed ? "Có" : "Không"], ["Ngày tạo tin", date(listing.createdAt)], ["Ngày công khai", date(listing.publishedAt)]
      ]}/><Fields title="Người bán và địa điểm" fields={[
        ["Tên người bán", show(listing.sellerName)], ["Tài khoản", show(sellerUsername)], ["Mã người bán", show(listing.sellerId)], ["Số điện thoại", show(listing.sellerPhone)],
        ["Tỉnh / thành phố", show(listing.province)], ["Quận / huyện", show(listing.district)], ["Địa chỉ", show(listing.addressText)]
      ]}/></div>
    </div>
    <Fields title="Thông số xe" fields={[
      ["Năm sản xuất", show(listing.manufactureYear).replace(/\./g, "")], ["Năm đăng ký", show(listing.registrationYear).replace(/\./g, "")], ["Số km đã đi", show(listing.mileageKm, " km")], ["Màu sắc", show(listing.exteriorColor)],
      ["Nhiên liệu", show(listing.fuelType)], ["Hộp số", show(listing.transmission)], ["Dung tích động cơ", show(listing.engineCapacityCc, " cc")], ["Tầm hoạt động", show(listing.rangeKm, " km")],
      ["Số chỗ", show(listing.seats)], ["Số đời chủ", show(listing.ownersCount)], ["Xuất xứ", show(listing.origin)]
    ]}/>
    <section className="rounded-xl border p-4"><h4 className="mb-3 font-bold">Mô tả đầy đủ của người bán</h4><p className="whitespace-pre-wrap break-words text-sm leading-7">{listing.description || "Chưa cung cấp mô tả."}</p></section>
    {listing.moderationNote && <section className="rounded-xl bg-amber-50 p-4 text-amber-900"><h4 className="font-bold">Ghi chú kiểm duyệt gần nhất</h4><p className="mt-2 whitespace-pre-wrap text-sm">{listing.moderationNote}</p></section>}
  </div>;
}