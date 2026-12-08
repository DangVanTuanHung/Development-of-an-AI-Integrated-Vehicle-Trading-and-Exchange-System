import { ArrowRight, BadgeCheck, MessageCircle, Send, Star } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  resolveMarketplaceMediaUrl,
  type MarketplaceListing,
  type MarketplaceSellerSummary,
} from "../services/marketplace";

const quickQuestions = [
  "Giá còn thương lượng được không?",
  "Xe còn bán không?",
  "Tôi có thể xem xe khi nào?",
  "Giấy tờ xe đã đầy đủ chưa?",
];

function lastReplyLabel(value: string | null) {
  if (!value) return "Chưa có lịch sử trả lời";
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  if (!Number.isFinite(minutes)) return "Chưa có lịch sử trả lời";
  if (minutes < 1) return "Vừa trả lời";
  if (minutes < 60) return `Trả lời ${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Trả lời ${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  return days < 30 ? `Trả lời ${days} ngày trước` : `Trả lời gần nhất ${new Date(value).toLocaleDateString("vi-VN")}`;
}

type Props = {
  listing: MarketplaceListing;
  summary: MarketplaceSellerSummary | null;
  summaryUnavailable: boolean;
  isOwner: boolean;
  sending: boolean;
  error: string;
  onSend: (message: string) => Promise<void>;
};

export default function MarketplaceSellerCard({ listing, summary, summaryUnavailable, isOwner, sending, error, onSend }: Props) {
  const [message, setMessage] = useState("");
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const text = message.trim();
    if (text && !sending && !isOwner) void onSend(text);
  };

  return (
    <section aria-label="Thông tin người đăng tin" className="min-w-0 overflow-hidden rounded-[30px] border border-violet-200 bg-white shadow-[0_18px_55px_rgba(74,29,142,.13)]">
      <div className="bg-gradient-to-r from-[#30236e] via-[#6d28d9] to-[#c026d3] px-5 py-5 text-white sm:px-7">
        <p className="mb-4 text-xs font-bold uppercase tracking-[.16em] text-white/75">Người đăng tin</p>
        <div className="flex items-center gap-4">
        <Link to={`/seller/${listing.sellerId}`} aria-label={`Xem hồ sơ của ${listing.sellerName}`} className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-full border-[3px] border-white/85 bg-violet-100 text-xl font-bold text-violet-700 shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
          {listing.sellerAvatarUrl && listing.sellerAvatarUrl !== failedAvatarUrl ? (
            <img
              src={resolveMarketplaceMediaUrl(listing.sellerAvatarUrl)}
              alt={`Ảnh đại diện của ${listing.sellerName}`}
              className="h-full w-full object-cover"
              onError={() => setFailedAvatarUrl(listing.sellerAvatarUrl ?? null)}
            />
          ) : listing.sellerName.charAt(0).toUpperCase()}
        </Link>
        <div className="min-w-0 flex-1">
          <Link to={`/seller/${listing.sellerId}`} className="break-words text-lg font-extrabold hover:underline focus-visible:underline">{listing.sellerName}</Link>
          <p className="mt-1 inline-flex items-center gap-1 text-sm text-white/80"><Star size={15} className="text-pink-200" /> {summary?.reviewCount ? `${summary.averageRating?.toFixed(1)} (${summary.reviewCount} đánh giá)` : "Chưa có đánh giá"}</p>
          {summary?.verified && (
            <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-white"><BadgeCheck size={14} /> Tài khoản đã xác thực</p>
          )}
        </div>
        </div>
      </div>
      <div className="p-5 sm:p-7">
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <div className="rounded-2xl bg-violet-50 px-2 py-3 text-center">
            <p className="text-xl font-extrabold text-violet-800">{summary?.soldCount ?? "—"}</p>
            <p className="mt-1 text-xs text-slate-600">Đã bán</p>
          </div>
          <div className="rounded-2xl bg-fuchsia-50 px-2 py-3 text-center">
            <p className="text-xl font-extrabold text-fuchsia-700">{summary?.activeCount ?? "—"}</p>
            <p className="mt-1 text-xs text-slate-600">Tin hoạt động</p>
          </div>
          <div className="rounded-2xl bg-pink-50 px-2 py-3 text-center">
            <p className="text-xl font-extrabold text-pink-600">{summary?.responseRate == null ? "—" : `${summary.responseRate}%`}</p>
            <p className="mt-1 text-xs text-slate-600">Phản hồi</p>
          </div>
        </div>
        <p className="mt-4 text-xs text-slate-500">
          {summary ? lastReplyLabel(summary.lastReplyAt) : summaryUnavailable ? "Chưa tải được số liệu người bán" : "Đang tải thông tin người bán"}
          {summary && summary.responseSampleSize > 0 ? ` · Dựa trên ${summary.responseSampleSize} hội thoại` : ""}
        </p>
      {!isOwner && (
        <>
          <form onSubmit={submit} className="mt-5 flex items-center gap-2 rounded-2xl border border-violet-100 bg-violet-50 p-2 pl-4 focus-within:ring-2 focus-within:ring-violet-400">
            <MessageCircle size={18} className="shrink-0 text-violet-500" />
            <input
              aria-label="Nhắn hỏi người bán"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Nhắn hỏi người bán..."
              maxLength={2000}
              className="min-w-0 flex-1 bg-transparent py-3 text-sm text-slate-900 outline-none placeholder:text-slate-400"
            />
            <button type="submit" disabled={!message.trim() || sending} className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 text-sm font-bold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">
              <Send size={15} /> {sending ? "Đang gửi" : "Gửi"}
            </button>
          </form>
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
            {quickQuestions.map((question) => (
              <button key={question} type="button" disabled={sending} onClick={() => void onSend(question)} className="shrink-0 rounded-full border border-violet-100 bg-white px-3 py-2 text-xs font-medium text-violet-800 transition hover:bg-violet-50 disabled:opacity-50">
                {question}
              </button>
            ))}
          </div>
          {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">{error}</p>}
        </>
      )}
      {isOwner && (
        <div className="mt-5 rounded-2xl border border-violet-100 bg-gradient-to-br from-violet-50 to-pink-50 p-4">
          <p className="text-sm font-bold text-violet-900">Đây là tin của bạn</p>
          <p className="mt-1 text-xs leading-5 text-slate-600">Theo dõi người quan tâm và cập nhật tin đăng của bạn.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link to="/messages" className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2.5 text-xs font-bold text-white hover:brightness-110">
              <MessageCircle size={15} /> Xem tin nhắn <ArrowRight size={14} />
            </Link>
            <Link to="/my-listings" className="inline-flex items-center gap-2 rounded-full border border-violet-200 bg-white px-4 py-2.5 text-xs font-bold text-violet-800 hover:bg-violet-50">
              Quản lý tin đăng <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      )}
      {!listing.sellerPhone && <p className="mt-3 text-xs text-slate-400">Người bán chưa cập nhật số điện thoại.</p>}
      </div>
    </section>
  );
}
