import { ArrowLeft, ExternalLink, Flag, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listingReportReasonLabels, marketplaceAPI, type MarketplaceListingReport } from "../services/marketplace";

const statusLabels: Record<string, string> = { OPEN: "Đang chờ xử lý", RESOLVED: "Đã xử lý", DISMISSED: "Đã bỏ qua" };
const resolutionLabels: Record<string, string> = { HIDE: "Đã ẩn tin", ACKNOWLEDGE: "Đã ghi nhận", DISMISS: "Không phát hiện vi phạm" };
const publicStatuses = new Set(["PUBLISHED", "RESERVED", "SOLD", "EXCHANGED"]);

export default function MarketplaceMyReportsPage() {
  const [reports, setReports] = useState<MarketplaceListingReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = async () => {
    setLoading(true); setError("");
    try { setReports(await marketplaceAPI.myReports()); }
    catch { setError("Không thể tải báo cáo của bạn. Hãy đăng nhập và thử lại."); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  return <main className="min-h-screen bg-[#faf7ff] px-5 pb-20 pt-32 sm:px-8">
    <div className="mx-auto max-w-5xl">
      <Link to="/products" className="inline-flex items-center gap-2 text-sm font-bold text-violet-700"><ArrowLeft size={17} /> Trở về tin đăng</Link>
      <div className="mt-5 flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-violet-600">MOTIONX · An toàn cộng đồng</p><h1 className="mt-2 text-3xl font-extrabold text-slate-900">Báo cáo của tôi</h1><p className="mt-2 text-sm text-slate-600">Theo dõi phản ánh đã gửi và kết quả xử lý từ đội ngũ quản lý.</p></div><button type="button" onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-violet-200 px-4 py-2.5 text-sm font-bold text-violet-700 disabled:opacity-50"><RefreshCw size={16} /> Làm mới</button></div>
      {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {loading ? <p className="mt-6 rounded-2xl bg-white p-8 text-slate-500">Đang tải báo cáo...</p> : reports.length === 0 ? <div className="mt-6 rounded-3xl border border-violet-100 bg-white p-12 text-center"><Flag size={36} className="mx-auto text-violet-300" /><p className="mt-3 font-bold text-slate-800">Bạn chưa gửi báo cáo nào</p><p className="mt-2 text-sm text-slate-500">Nếu thấy tin đăng có vấn đề, dùng nút Báo cáo trên trang chi tiết xe.</p></div> : <div className="mt-6 space-y-4">{reports.map(report => <article key={report.id} className="rounded-2xl border border-violet-100 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs text-slate-400">Báo cáo #{report.id} · {new Date(report.createdAt).toLocaleString("vi-VN")}</p><h2 className="mt-1 text-lg font-extrabold text-slate-900">{report.listingTitle}</h2></div><span className={`rounded-full px-3 py-1.5 text-xs font-bold ${report.status === "OPEN" ? "bg-amber-50 text-amber-800" : report.status === "RESOLVED" ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-700"}`}>{statusLabels[report.status] || report.status}</span></div>
        <p className="mt-3 text-sm font-bold text-violet-700">{listingReportReasonLabels[report.reasonCode] || "Lý do khác"}</p><p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">{report.details}</p>
        {report.evidenceUrl && <a href={report.evidenceUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-violet-700 hover:underline"><ExternalLink size={14} /> Chứng cứ đã gửi</a>}
        {report.status !== "OPEN" && <div className="mt-4 rounded-xl bg-violet-50 p-4 text-sm"><p className="font-bold text-violet-900">{resolutionLabels[report.resolution || ""] || "Kết quả xử lý"}</p><p className="mt-1 whitespace-pre-wrap text-slate-700">{report.resolutionNote}</p>{report.resolvedAt && <p className="mt-2 text-xs text-slate-500">Xử lý lúc {new Date(report.resolvedAt).toLocaleString("vi-VN")}</p>}</div>}
        {publicStatuses.has(report.listingStatus) && <Link to={`/listing/${report.listingPublicId}`} className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-violet-700 hover:underline">Xem tin đăng <ExternalLink size={14} /></Link>}
      </article>)}</div>}
    </div>
  </main>;
}
