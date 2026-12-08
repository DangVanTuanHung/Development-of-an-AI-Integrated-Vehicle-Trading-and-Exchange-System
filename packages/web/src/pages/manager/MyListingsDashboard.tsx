import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { AlertCircle, ArrowRight, ArrowUpRight, CheckCircle2, Clock3, Eye, Heart, MapPin, Pencil, Plus, RefreshCw, Search, Send, ShieldAlert, Sparkles, Trash2 } from "lucide-react";
import VehicleThumbnail from "../../components/VehicleThumbnail";
import MarketplaceListingStatistics from "../../components/MarketplaceListingStatistics";
import { listingManagementActions, listingManagementLabels, type ListingManagementAction } from "../../../../shared-code/src/utils/marketplaceListingManagement";
import { formatMarketplacePrice, marketplaceAPI, type MarketplaceListing } from "../../services/marketplace";
import { listingNeedsAttention, listingStatusInfo } from "../../services/listingStatus";
import "../../styles/my-listings.css";

const filters = [
  { value: "ALL", label: "Tất cả" },
  { value: "ATTENTION", label: "Cần theo dõi" },
  { value: "PUBLISHED", label: "Đang hiển thị" },
  { value: "PENDING_REVIEW", label: "Chờ duyệt" },
  { value: "DRAFT", label: "Bản nháp" },
  { value: "REJECTED", label: "Bị từ chối" },
  { value: "SUSPENDED", label: "Đình chỉ" },
  { value: "HIDDEN", label: "Đã ẩn" },
  { value: "EXPIRED", label: "Hết hạn" },
  { value: "ARCHIVED", label: "Đã gỡ" }
] as const;

const shortStatus: Record<string, string> = {
  DRAFT: "Bản nháp", PENDING_REVIEW: "Chờ duyệt", PUBLISHED: "Đang hiển thị",
  REJECTED: "Cần chỉnh sửa", SUSPENDED: "Đình chỉ", RESERVED: "Đang giao dịch",
  SOLD: "Đã bán", EXCHANGED: "Đã trao đổi", HIDDEN: "Đã ẩn", EXPIRED: "Hết hạn", ARCHIVED: "Đã gỡ"
};

const formatDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
};

export default function MyListingsDashboard() {
  const location = useLocation();
  const management = location.pathname.startsWith("/manager");
  const selectedListing = new URLSearchParams(location.search).get("listing");
  const [listings, setListings] = useState<MarketplaceListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [workingId, setWorkingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("ALL");
  const [query, setQuery] = useState("");
  const [statsId, setStatsId] = useState<string | null>(null);
  const mutation = useRef(false);
  const snapshot = useRef(0);

  const load = async (silent = false) => {
    if (silent) setRefreshing(true); else setLoading(true);
    setError("");
    const revision = snapshot.current;
    try {
      const response = await marketplaceAPI.ownListings();
      if (revision === snapshot.current) setListings(response);
    }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Không thể tải tin đăng."); }
    finally { setLoading(false); setRefreshing(false); }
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

  useEffect(() => {
    if (selectedListing && !loading) document.getElementById("listing-" + selectedListing)?.scrollIntoView({ block: "center" });
  }, [selectedListing, loading]);

  const mutate = async (id: string, task: () => Promise<MarketplaceListing>) => {
    if (mutation.current) return;
    mutation.current = true;
    snapshot.current++;
    setWorkingId(id); setError("");
    try {
      const updated = await task();
      snapshot.current++;
      setListings(current => current.map(item => item.publicId === id ? updated : item));
    } catch (cause) {
      const response = cause as { response?: { data?: { message?: string } } };
      setError(response.response?.data?.message || "Không thể thay đổi trạng thái tin. Hãy thử lại.");
    } finally {
      mutation.current = false;
      setWorkingId(null);
    }
  };
  const manage = (id: string, action: ListingManagementAction) => {
    if (window.confirm(listingManagementLabels[action].confirmation)) void mutate(id, () => marketplaceAPI.manageListing(id, action));
  };
  const count = (value: string) => listings.filter(item => value === "ALL" || (value === "ATTENTION" ? listingNeedsAttention(item.status) : item.status === value)).length;
  const attention = count("ATTENTION");
  const completed = listings.filter(item => ["SOLD", "EXCHANGED"].includes(item.status)).length;
  const normalizedQuery = query.trim().toLocaleLowerCase("vi-VN");
  const visible = listings.filter(item => item.publicId === selectedListing || (filter === "ALL" || (filter === "ATTENTION" ? listingNeedsAttention(item.status) : item.status === filter))
    && (!normalizedQuery || `${item.title} ${item.province} ${item.district || ""} ${item.id}`.toLocaleLowerCase("vi-VN").includes(normalizedQuery)));
  const createUrl = management ? "/manager/products/new" : "/sell";

  return <main className="my-listings">
    <section className="my-listings__hero">
      <div className="my-listings__hero-copy">
        <span className="my-listings__eyebrow"><Sparkles size={14} /> KHÔNG GIAN NGƯỜI BÁN</span>
        <h1>{management ? "Quản lý tin đăng" : "Tin của tôi"}</h1>
        <p>Theo dõi xe đang bán, cập nhật thông tin và nắm rõ trạng thái kiểm duyệt trong một nơi.</p>
      </div>
      <Link to={createUrl} className="my-listings__create"><Plus size={19} /> Đăng tin mới <ArrowUpRight size={17} /></Link>
      <div className="my-listings__hero-orb" aria-hidden="true" />
    </section>

    <section className="my-listings__stats" aria-label="Tổng quan tin đăng">
      <div className="my-listings__stat"><span className="my-listings__stat-icon my-listings__stat-icon--purple"><Eye size={20} /></span><strong>{listings.length}</strong><span>Tổng tin đăng</span></div>
      <div className="my-listings__stat"><span className="my-listings__stat-icon my-listings__stat-icon--green"><CheckCircle2 size={20} /></span><strong>{count("PUBLISHED")}</strong><span>Đang hiển thị</span></div>
      <div className="my-listings__stat"><span className="my-listings__stat-icon my-listings__stat-icon--amber"><Clock3 size={20} /></span><strong>{attention}</strong><span>Cần theo dõi</span></div>
      <div className="my-listings__stat"><span className="my-listings__stat-icon my-listings__stat-icon--pink"><Heart size={20} /></span><strong>{completed}</strong><span>Đã hoàn tất</span></div>
    </section>

    {attention > 0 && !loading ? <section className="my-listings__attention" aria-label="Tin cần theo dõi">
      <span className="my-listings__attention-icon"><ShieldAlert size={20} /></span>
      <div><strong>{attention} tin cần theo dõi</strong><p>Kiểm tra bản nháp, tin chờ duyệt hoặc phản hồi kiểm duyệt để tiếp tục bán xe.</p></div>
      <button type="button" onClick={() => setFilter("ATTENTION")}>Xem tin <ArrowRight size={15} /></button>
    </section> : null}

    <section className="my-listings__workspace" aria-label="Danh sách tin đăng">
      <div className="my-listings__section-heading"><div><h2>Danh sách tin đăng</h2><p>Trạng thái được cập nhật tự động mỗi 30 giây.</p></div><button type="button" onClick={() => void load(true)} disabled={refreshing} className="my-listings__refresh"><RefreshCw size={16} className={refreshing ? "animate-spin" : ""} /> Cập nhật</button></div>
      {listings.length > 0 ? <div className="my-listings__tools">
        <label className="my-listings__search"><Search size={18} /><input aria-label="Tìm tin đăng" value={query} onChange={event => setQuery(event.target.value)} placeholder="Tìm theo tên xe, khu vực hoặc mã tin" /></label>
        <div className="my-listings__filters" aria-label="Lọc trạng thái">{filters.map(option => <button key={option.value} type="button" aria-pressed={filter === option.value} onClick={() => setFilter(option.value)} className={filter === option.value ? "is-active" : ""}>{option.label}<span>{count(option.value)}</span></button>)}</div>
      </div> : null}
      {error ? <div role="alert" className="my-listings__error"><AlertCircle size={18} /><span>{error}</span><button type="button" onClick={() => void load()}>Thử lại</button></div> : null}
      {loading ? <div className="my-listings__grid" aria-label="Đang tải tin đăng">{[0, 1, 2, 3].map(index => <div key={index} className="my-listings__skeleton" />)}</div>
        : error && !listings.length ? null
        : !listings.length && !error ? <div className="my-listings__empty"><span><Plus size={28} /></span><h3>Bắt đầu với tin đầu tiên</h3><p>Đăng xe của bạn để người mua tìm thấy và liên hệ trực tiếp.</p><Link to={createUrl}>Đăng tin bán xe <ArrowRight size={16} /></Link></div>
          : !visible.length ? <div className="my-listings__empty"><span><Search size={28} /></span><h3>Chưa tìm thấy tin phù hợp</h3><p>Thử từ khóa khác hoặc xem tất cả tin đăng.</p><button type="button" onClick={() => { setFilter("ALL"); setQuery(""); }}>Xóa bộ lọc</button></div>
            : <div className="my-listings__grid">{visible.map(item => {
              const info = listingStatusInfo(item.status);
              const canEdit = ["DRAFT", "REJECTED", "PUBLISHED", "PENDING_REVIEW"].includes(item.status);
              const canPublish = ["DRAFT", "REJECTED"].includes(item.status);
              const viewLabel = item.status === "PUBLISHED" ? "Xem tin" : ["RESERVED", "SOLD", "EXCHANGED"].includes(item.status) ? "Chi tiết" : "Xem trước";
              return <article id={`listing-${item.publicId}`} key={item.publicId} className={`my-listing ${item.publicId === selectedListing ? "ring-2 ring-violet-500" : ""}`}>
                <div className="my-listing__visual"><Link to={`/listing/${item.publicId}`} aria-label={`Xem ${item.title}`}><VehicleThumbnail url={item.imageUrl} alt={item.title} className="my-listing__media" /></Link><span className="my-listing__status" data-status={item.status}>{shortStatus[item.status] || info.label}</span></div>
                <div className="my-listing__body"><div className="my-listing__top"><span>MÃ TIN #{item.id}</span>{formatDate(item.createdAt) ? <span>{formatDate(item.createdAt)}</span> : null}</div>
                  <h3><Link to={`/listing/${item.publicId}`}>{item.title}</Link></h3>
                  <p className="my-listing__price">{formatMarketplacePrice(item.price)}</p>
                  <div className="my-listing__meta"><span><MapPin size={15} />{[item.district, item.province].filter(Boolean).join(", ") || "Chưa có khu vực"}</span><span><Eye size={15} />{item.viewCount || 0} lượt xem</span></div>
                  {listingNeedsAttention(item.status) ? <p className="my-listing__notice">{info.message}</p> : null}
                  {item.moderationNote && ["REJECTED", "SUSPENDED"].includes(item.status) ? <p className="my-listing__moderation"><AlertCircle size={15} />{item.moderationNote}</p> : null}
                  <div className="my-listing__actions"><Link to={`/listing/${item.publicId}`} className="my-listing__action my-listing__action--primary">{viewLabel} <ArrowUpRight size={15} /></Link>
                    {canEdit ? <Link to={management ? `/manager/products/${item.publicId}/edit` : `/sell/${item.publicId}/edit`} className="my-listing__action"><Pencil size={15} /> Sửa tin</Link> : null}
                    {canPublish ? <button type="button" disabled={workingId !== null} onClick={() => void mutate(item.publicId, () => marketplaceAPI.publishListing(item.publicId))} className="my-listing__action"><Send size={15} />{workingId === item.publicId ? "Đang gửi..." : "Gửi duyệt"}</button> : null}
                    {canEdit ? <button type="button" disabled={workingId !== null} onClick={() => { if (window.confirm("Gỡ tin và lưu trữ lịch sử?")) void mutate(item.publicId, () => marketplaceAPI.withdrawListing(item.publicId)); }} className="my-listing__action my-listing__action--quiet"><Trash2 size={15} /> Gỡ tin</button> : null}
                    {listingManagementActions(item.status).map(action => <button key={action} type="button" disabled={workingId !== null} onClick={() => manage(item.publicId, action)}
                      className="my-listing__action">{listingManagementLabels[action].label}</button>)}
                    <button type="button" className="my-listing__action" aria-expanded={statsId === item.publicId}
                      onClick={() => setStatsId(statsId === item.publicId ? null : item.publicId)}>{statsId === item.publicId ? "Đóng thống kê" : "Xem thống kê"}</button>
                    {statsId === item.publicId && <MarketplaceListingStatistics key={item.publicId} id={item.publicId} />}
                  </div>
                </div>
              </article>;
            })}</div>}
    </section>
  </main>;
}
