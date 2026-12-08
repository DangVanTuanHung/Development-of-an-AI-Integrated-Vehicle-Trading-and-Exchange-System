import { ArrowLeft, ArrowRight, BadgeCheck, Bike, CalendarDays, CarFront, MapPin, MessageCircle, Share2, Star, UserCheck, UserPlus } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "@ebike/shared-code/hooks";
import { marketplaceSellerReviewTags } from "../../../shared-code/src/utils/marketplaceSellerProfile";
import {
  formatMarketplacePrice,
  marketplaceAPI,
  resolveMarketplaceMediaUrl,
  type MarketplaceSellerProfile,
} from "../services/marketplace";

type ListingTab = "active" | "sold";
const reviewTags = marketplaceSellerReviewTags;

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("vi-VN");
}

function Stars({ value, size = 15 }: { value: number; size?: number }) {
  return <span className="inline-flex gap-0.5" aria-label={`${value} trên 5 sao`}>
    {Array.from({ length: 5 }, (_, index) => <Star key={index} size={size} fill={index < value ? "currentColor" : "none"} className="text-pink-500" />)}
  </span>;
}

export default function MarketplaceSellerProfilePage() {
  const { sellerId } = useParams();
  const { user, isAuthenticated } = useAuth();
  return <SellerProfile key={`${sellerId || ""}:${isAuthenticated ? user?.id ?? "signed-in" : "public"}`} sellerId={sellerId} />;
}

function SellerProfile({ sellerId }: { sellerId?: string }) {
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const [profile, setProfile] = useState<MarketplaceSellerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [listingTab, setListingTab] = useState<ListingTab>("active");
  const [visibleListingCount, setVisibleListingCount] = useState(8);
  const [ratingFilter, setRatingFilter] = useState(0);
  const [tagFilter, setTagFilter] = useState("");
  const [failedAvatar, setFailedAvatar] = useState("");
  const [shareStatus, setShareStatus] = useState("");
  const [followSaving, setFollowSaving] = useState(false);
  const [followStatus, setFollowStatus] = useState("");
  const [transactionKey, setTransactionKey] = useState("");
  const [rating, setRating] = useState(5);
  const [tag, setTag] = useState("");
  const [comment, setComment] = useState("");
  const [reviewSaving, setReviewSaving] = useState(false);
  const [reviewStatus, setReviewStatus] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true); setProfile(null); setError(""); setListingTab("active"); setVisibleListingCount(8);
    setRatingFilter(0); setTagFilter(""); setFailedAvatar("");
    if (!sellerId || !/^\d+$/.test(sellerId)) {
      setError("Không tìm thấy người đăng tin."); setLoading(false);
    } else {
      void marketplaceAPI.sellerProfile(sellerId)
        .then(value => { if (active) setProfile(value); })
        .catch(() => { if (active) setError("Không thể tải hồ sơ người đăng tin."); })
        .finally(() => { if (active) setLoading(false); });
    }
    return () => { active = false; };
  }, [sellerId, isAuthenticated]);

  const activeListings = useMemo(() => profile?.listings.filter(item => item.status === "PUBLISHED" || item.status === "RESERVED") ?? [], [profile]);
  const soldListings = useMemo(() => profile?.listings.filter(item => item.status === "SOLD" || item.status === "EXCHANGED") ?? [], [profile]);
  const shownListings = listingTab === "active" ? activeListings : soldListings;
  const filteredReviews = profile?.reviews.filter(review =>
    (ratingFilter === 0 || review.rating === ratingFilter) && (!tagFilter || review.tag === tagFilter)
  ) ?? [];
  const isOwner = Number(user?.id) === profile?.id;

  const toggleFollow = async () => {
    if (!profile || followSaving) return;
    if (!isAuthenticated) {
      navigate("/auth", { state: { from: `/seller/${profile.id}` } });
      return;
    }
    setFollowSaving(true); setFollowStatus("");
    try {
      const result = await marketplaceAPI.setSellerFollow(profile.id, !profile.following);
      setProfile(value => value ? { ...value, following: result.following, followerCount: result.followerCount } : value);
    } catch {
      setFollowStatus("Không thể cập nhật theo dõi lúc này.");
    } finally {
      setFollowSaving(false);
    }
  };

  const submitReview = async (event: FormEvent) => {
    event.preventDefault();
    if (!profile || !transactionKey || reviewSaving) return;
    const transaction = profile.reviewableTransactions.find(item => `${item.kind}:${item.publicId}` === transactionKey);
    if (!transaction || comment.trim().length < 10) return;
    setReviewSaving(true); setReviewStatus("");
    try {
      await marketplaceAPI.reviewSeller(profile.id, {
        transactionPublicId: transaction.publicId,
        kind: transaction.kind,
        rating,
        tag: tag || undefined,
        comment: comment.trim(),
      });
      setProfile(current => current ? {
        ...current,
        reviewableTransactions: current.reviewableTransactions.filter(item => item.kind !== transaction.kind || item.publicId !== transaction.publicId),
      } : current);
      setTransactionKey(""); setComment(""); setTag(""); setRating(5);
      setRatingFilter(0); setTagFilter("");
      setReviewStatus("Đã gửi đánh giá của bạn.");
      try {
        setProfile(await marketplaceAPI.sellerProfile(profile.id));
      } catch {
        setReviewStatus("Đã gửi đánh giá. Tải lại trang để xem đánh giá vừa đăng.");
      }
    } catch {
      setReviewStatus("Không thể gửi đánh giá. Vui lòng kiểm tra giao dịch và thử lại.");
    } finally {
      setReviewSaving(false);
    }
  };

  if (loading) return <main className="grid min-h-screen place-items-center bg-[#faf7ff] pt-24 text-violet-700">Đang tải hồ sơ người đăng tin...</main>;
  if (error || !profile) return <main className="grid min-h-screen place-items-center bg-[#faf7ff] pt-24 text-slate-700">{error || "Không tìm thấy người đăng tin."}</main>;

  return <main className="min-h-screen bg-[#faf7ff] px-4 pb-20 pt-28 sm:px-7">
    <div className="mx-auto max-w-7xl">
      <Link to="/products" className="mb-5 inline-flex items-center gap-2 text-sm font-bold text-violet-700 hover:underline"><ArrowLeft size={16} /> Trở về tin đăng</Link>
      <div className="overflow-hidden rounded-[30px] border border-violet-100 bg-white shadow-[0_18px_55px_rgba(57,30,99,.09)]">
        <div className="relative h-40 overflow-hidden bg-gradient-to-r from-[#30236e] via-[#6d28d9] to-[#c026d3] sm:h-52">
          <div className="absolute -left-12 -top-24 h-72 w-72 rounded-full border-[42px] border-white/10" />
          <div className="absolute right-12 top-5 h-40 w-40 rounded-full bg-pink-300/15 blur-2xl" />
          <Bike size={100} strokeWidth={1.2} className="absolute right-8 top-4 rotate-[-12deg] text-white/25 sm:right-28" />
          <CarFront size={116} strokeWidth={1.2} className="absolute bottom-[-24px] right-28 text-white/20 sm:right-72" />
          <p className="absolute bottom-6 left-6 text-sm font-extrabold uppercase tracking-[.22em] text-white sm:left-8">MOTIONX <span className="font-normal text-white/70">/ Người đăng tin</span></p>
        </div>
        <div className="relative px-5 pb-6 pt-12 sm:px-8 sm:pt-7">
          <div className="absolute -top-10 left-5 grid h-20 w-20 place-items-center overflow-hidden rounded-full border-4 border-white bg-violet-100 text-2xl font-bold text-violet-700 shadow-lg sm:-top-12 sm:left-8 sm:h-24 sm:w-24">
            {profile.avatarUrl && profile.avatarUrl !== failedAvatar ? <img src={resolveMarketplaceMediaUrl(profile.avatarUrl)} alt={`Ảnh đại diện của ${profile.name}`} onError={() => setFailedAvatar(profile.avatarUrl || "")} className="h-full w-full object-cover" /> : profile.name.charAt(0).toUpperCase()}
          </div>
          <div className="flex flex-wrap items-start justify-between gap-4 sm:pl-28">
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900">{profile.name}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
                <span className="inline-flex items-center gap-1 text-pink-600"><Star size={15} fill="currentColor" /> {profile.summary.averageRating == null ? "Chưa có đánh giá" : `${profile.summary.averageRating.toFixed(1)} (${profile.summary.reviewCount} đánh giá)`}</span>
                {profile.summary.verified && <span className="inline-flex items-center gap-1 text-emerald-700"><BadgeCheck size={15} /> Đã xác thực</span>}
                <span className="inline-flex items-center gap-1"><CalendarDays size={15} /> Tham gia từ {formatDate(profile.memberSince)}</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                {profile.listingLocation && <span className="inline-flex items-center gap-1"><MapPin size={13} /> Khu vực đăng tin: {profile.listingLocation}</span>}
                <span>Phản hồi: {profile.summary.responseRate == null ? "Chưa có dữ liệu" : `${profile.summary.responseRate}%`}</span>
                <span>{profile.summary.soldCount} đã bán · {profile.summary.activeCount} tin hoạt động</span>
                <span>{profile.followerCount} người theo dõi</span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(window.location.href); setShareStatus("Đã sao chép liên kết hồ sơ."); } catch { setShareStatus("Không thể sao chép liên kết lúc này."); } }} className="inline-flex items-center gap-2 rounded-full border border-violet-200 bg-white px-4 py-2.5 text-sm font-bold text-violet-800 hover:bg-violet-50"><Share2 size={16} /> Chia sẻ</button>
              {!isOwner && <button type="button" onClick={() => void toggleFollow()} disabled={followSaving} className={`inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-bold disabled:opacity-50 ${profile.following ? "border border-violet-200 bg-violet-50 text-violet-800" : "bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white"}`}>{profile.following ? <UserCheck size={16} /> : <UserPlus size={16} />}{profile.following ? "Đang theo dõi" : "Theo dõi"}</button>}
              {isOwner ? <Link to="/my-listings" className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2.5 text-sm font-bold text-white">Quản lý tin <ArrowRight size={15} /></Link>
                : activeListings[0] && <Link to={`/listing/${activeListings[0].publicId}`} className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2.5 text-sm font-bold text-white"><MessageCircle size={16} /> Liên hệ qua tin đăng</Link>}
            </div>
          </div>
          {shareStatus && <p className="mt-3 text-xs text-violet-700 sm:pl-28" role="status">{shareStatus}</p>}
          {followStatus && <p className="mt-3 text-xs text-red-600 sm:pl-28" role="alert">{followStatus}</p>}
        </div>
      </div>

      <section className="mt-6 rounded-[30px] border border-violet-100 bg-white p-5 shadow-[0_12px_35px_rgba(57,30,99,.06)] sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><p className="text-xs font-bold uppercase tracking-[.16em] text-violet-600">Gian hàng</p><h2 className="mt-1 text-2xl font-extrabold text-slate-900">Tất cả tin đăng <span className="text-violet-600">({profile.listings.length})</span></h2></div>
          <div className="flex gap-2 rounded-full bg-violet-50 p-1 text-sm">
            <button type="button" onClick={() => { setListingTab("active"); setVisibleListingCount(8); }} aria-pressed={listingTab === "active"} className={`rounded-full px-4 py-2 font-bold ${listingTab === "active" ? "bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white" : "text-violet-800"}`}>Tin hoạt động ({activeListings.length})</button>
            <button type="button" onClick={() => { setListingTab("sold"); setVisibleListingCount(8); }} aria-pressed={listingTab === "sold"} className={`rounded-full px-4 py-2 font-bold ${listingTab === "sold" ? "bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white" : "text-violet-800"}`}>Đã bán/đổi ({soldListings.length})</button>
          </div>
        </div>
        {shownListings.length ? <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {shownListings.slice(0, visibleListingCount).map(item => <Link key={item.publicId} to={`/listing/${item.publicId}`} className="group overflow-hidden rounded-2xl border border-violet-100 bg-white transition hover:-translate-y-1 hover:shadow-lg hover:shadow-violet-100">
            <div className="aspect-[4/3] bg-violet-50">{item.imageUrl ? <img src={resolveMarketplaceMediaUrl(item.imageUrl)} alt={item.title} className="h-full w-full object-contain" loading="lazy" /> : <div className="grid h-full place-items-center text-violet-300"><Bike size={48} /></div>}</div>
            <div className="p-4"><p className="line-clamp-2 min-h-11 text-sm font-bold text-slate-900 group-hover:text-violet-700">{item.title}</p><p className="mt-2 font-extrabold text-pink-600">{formatMarketplacePrice(item.price)}</p><p className="mt-2 flex items-center gap-1 text-xs text-slate-500"><MapPin size={13} /> {[item.district, item.province].filter(Boolean).join(", ")}</p></div>
          </Link>)}
        </div> : <div className="mt-6 rounded-2xl bg-violet-50 p-8 text-center text-sm text-slate-600">{listingTab === "active" ? "Hiện chưa có tin đang bán." : "Chưa có xe đã bán hoặc trao đổi."}</div>}
        {shownListings.length > visibleListingCount && <button type="button" onClick={() => setVisibleListingCount(count => count + 8)} className="mx-auto mt-6 block rounded-full border border-violet-200 px-5 py-2.5 text-sm font-bold text-violet-700 hover:bg-violet-50">Xem thêm tin đăng</button>}
      </section>

      <section className="mt-6 rounded-[30px] border border-violet-100 bg-white p-5 shadow-[0_12px_35px_rgba(57,30,99,.06)] sm:p-8">
        <div><p className="text-xs font-bold uppercase tracking-[.16em] text-violet-600">Cộng đồng</p><h2 className="mt-1 text-2xl font-extrabold text-slate-900">Đánh giá người bán</h2></div>
        <div className="mt-5 flex flex-wrap items-center gap-4 rounded-2xl bg-gradient-to-r from-violet-50 to-pink-50 p-5">
          <div className="text-4xl font-extrabold text-violet-800">{profile.summary.averageRating == null ? "—" : profile.summary.averageRating.toFixed(1)}<span className="text-base text-slate-400">/5</span></div>
          <div><Stars value={Math.round(profile.summary.averageRating ?? 0)} size={18} /><p className="mt-1 text-sm text-slate-600">{profile.summary.reviewCount} đánh giá từ giao dịch hoàn tất</p></div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          {[0, 5, 4, 3, 2, 1].map(value => <button key={value} type="button" onClick={() => setRatingFilter(value)} aria-pressed={ratingFilter === value} className={`rounded-full px-3 py-2 text-xs font-bold ${ratingFilter === value ? "bg-violet-700 text-white" : "border border-violet-100 bg-white text-violet-700 hover:bg-violet-50"}`}>{value === 0 ? `Tất cả (${profile.reviews.length})` : `${value} sao (${profile.reviews.filter(review => review.rating === value).length})`}</button>)}
        </div>
        {profile.reviews.length > 0 && <div className="mt-3 flex flex-wrap gap-2">
          {["", ...reviewTags].map(value => <button key={value || "all"} type="button" onClick={() => setTagFilter(value)} aria-pressed={tagFilter === value} className={`rounded-full px-3 py-1.5 text-xs ${tagFilter === value ? "bg-pink-500 font-bold text-white" : "border border-pink-100 text-pink-700 hover:bg-pink-50"}`}>{value || "Mọi nhận xét"}{value ? ` (${profile.reviews.filter(review => review.tag === value).length})` : ""}</button>)}
        </div>}
        {filteredReviews.length ? <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredReviews.map(review => <article key={review.publicId} className="rounded-2xl border border-violet-100 p-4">
            <div className="flex items-center gap-2"><span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-violet-100 font-bold text-violet-700">{review.reviewerAvatarUrl ? <img src={resolveMarketplaceMediaUrl(review.reviewerAvatarUrl)} alt="" className="h-full w-full object-cover" /> : review.reviewerName.charAt(0).toUpperCase()}</span><div><p className="text-sm font-bold text-slate-900">{review.reviewerName}</p><p className="text-xs text-slate-400">{formatDate(review.createdAt)}</p></div></div>
            <div className="mt-3"><Stars value={review.rating} />{review.tag && <span className="ml-2 rounded-full bg-pink-50 px-2 py-1 text-xs text-pink-700">{review.tag}</span>}</div>
            <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">{review.comment}</p>
            {review.listingTitle && <p className="mt-3 border-t border-violet-50 pt-3 text-xs text-slate-500">Giao dịch: {review.listingTitle}</p>}
          </article>)}
        </div> : <div className="mt-5 rounded-2xl bg-violet-50 p-8 text-center text-sm text-slate-600">{profile.reviews.length ? "Không có đánh giá phù hợp bộ lọc." : "Người bán chưa có đánh giá. Đánh giá sẽ hiển thị sau khi giao dịch hoàn tất."}</div>}

        {profile.reviewableTransactions.length > 0 && <form onSubmit={submitReview} className="mt-7 rounded-2xl border border-violet-200 bg-violet-50/50 p-5">
          <h3 className="text-lg font-extrabold text-violet-900">Viết đánh giá của bạn</h3><p className="mt-1 text-xs text-slate-600">Chỉ giao dịch đã hoàn tất mới có thể đánh giá, mỗi giao dịch một lần.</p>
          <label className="mt-4 block text-sm font-bold text-slate-700">Giao dịch
            <select required value={transactionKey} onChange={event => setTransactionKey(event.target.value)} className="mt-2 w-full rounded-xl border border-violet-200 bg-white px-4 py-3 font-normal outline-none focus:border-violet-500"><option value="">Chọn giao dịch</option>{profile.reviewableTransactions.map(item => <option key={`${item.kind}:${item.publicId}`} value={`${item.kind}:${item.publicId}`}>{item.kind === "EXCHANGE" ? "Trao đổi" : "Mua bán"} · {item.listingTitle}</option>)}</select>
          </label>
          <div className="mt-4"><p className="text-sm font-bold text-slate-700">Số sao</p><div className="mt-2 flex gap-2">{[1, 2, 3, 4, 5].map(value => <button key={value} type="button" onClick={() => setRating(value)} aria-label={`${value} sao`} aria-pressed={rating === value} className="rounded-lg p-1 text-pink-500 hover:bg-pink-50"><Star size={26} fill={value <= rating ? "currentColor" : "none"} /></button>)}</div></div>
          <label className="mt-4 block text-sm font-bold text-slate-700">Điểm nổi bật
            <select value={tag} onChange={event => setTag(event.target.value)} className="mt-2 w-full rounded-xl border border-violet-200 bg-white px-4 py-3 font-normal outline-none focus:border-violet-500"><option value="">Không chọn</option>{reviewTags.map(value => <option key={value}>{value}</option>)}</select>
          </label>
          <label className="mt-4 block text-sm font-bold text-slate-700">Nhận xét
            <textarea required minLength={10} maxLength={2000} value={comment} onChange={event => setComment(event.target.value)} rows={4} placeholder="Chia sẻ trải nghiệm giao dịch của bạn..." className="mt-2 w-full resize-y rounded-xl border border-violet-200 bg-white px-4 py-3 font-normal outline-none focus:border-violet-500" />
          </label>
          <button disabled={reviewSaving} className="mt-4 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{reviewSaving ? "Đang gửi..." : "Gửi đánh giá"}</button>
        </form>}
        {reviewStatus && <p role="status" className="mt-3 text-sm text-violet-700">{reviewStatus}</p>}
      </section>
    </div>
  </main>;
}
