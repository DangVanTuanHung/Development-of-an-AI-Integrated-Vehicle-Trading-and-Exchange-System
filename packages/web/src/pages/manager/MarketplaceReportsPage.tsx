import { ExternalLink, RefreshCw, ShieldCheck, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@ebike/shared-code/hooks";
import { apiClient } from "@ebike/shared-code/api";
import { listingReportReasonLabels, type MarketplaceListingReport } from "../../services/marketplace";
import ListingModerationDetail from "./ListingModerationDetail";
import VehicleThumbnail from "../../components/VehicleThumbnail";

type StaffReport = MarketplaceListingReport & {
  reporter: string;
  reporterId: number;
  seller: string;
  sellerId: number;
  imageUrl: string | null;
  resolvedBy: string | null;
};
type ReportAction = "HIDE" | "ACKNOWLEDGE" | "DISMISS";
const actionLabels: Record<ReportAction, string> = { HIDE: "Ẩn tin vi phạm", ACKNOWLEDGE: "Ghi nhận và xử lý", DISMISS: "Bỏ qua báo cáo" };
const statusLabels: Record<string, string> = { OPEN: "Chờ xử lý", RESOLVED: "Đã xử lý", DISMISSED: "Đã bỏ qua" };

export default function MarketplaceReportsPage() {
  const { user } = useAuth();
  const location = useLocation();
  const base = location.pathname.startsWith("/admin") ? "/admin" : "/manager";
  const [reports, setReports] = useState<StaffReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState(new URLSearchParams(location.search).get("status") ?? "OPEN");
  const [visibleCount, setVisibleCount] = useState(20);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [decision, setDecision] = useState<{ report: StaffReport; action: ReportAction } | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true); setError("");
    try { setReports((await apiClient.get<StaffReport[]>("/manager/marketplace/reports")).data); }
    catch { setError("Không thể tải hàng đợi báo cáo. Vui lòng thử lại."); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  useEffect(() => { setFilter(new URLSearchParams(location.search).get("status") ?? "OPEN"); }, [location.search]);

  const begin = (report: StaffReport, action: ReportAction) => { setDecision({ report, action }); setNote(""); setError(""); };
  const resolve = async (event: FormEvent) => {
    event.preventDefault();
    if (!decision || busy || note.trim().length < 10) return;
    setBusy(true); setError(""); setSuccess("");
    try {
      const result = (await apiClient.post<{ status: string; processedCount: number }>(`/manager/marketplace/reports/${decision.report.id}/resolve`, { action: decision.action, note: note.trim() })).data;
      setDecision(null); setExpanded(null);
      setSuccess(result.processedCount > 1 ? `Đã xử lý ${result.processedCount} báo cáo cùng tin đăng.` : "Đã lưu kết quả xử lý và thông báo cho người gửi.");
      await load();
    } catch (failure: unknown) {
      const response = failure as { response?: { data?: { message?: string; detail?: string } } };
      setError(response.response?.data?.message || response.response?.data?.detail || "Không thể xử lý báo cáo. Hãy tải lại và thử lại.");
    } finally { setBusy(false); }
  };
  const visible = reports.filter(report => {
    const matchesStatus = !filter || report.status === filter;
    const text = [report.listingTitle, report.reporter, report.seller, report.details, report.id].join(" ").toLocaleLowerCase("vi");
    return matchesStatus && text.includes(query.trim().toLocaleLowerCase("vi"));
  });
  const counts = { OPEN: reports.filter(item => item.status === "OPEN").length, RESOLVED: reports.filter(item => item.status === "RESOLVED").length, DISMISSED: reports.filter(item => item.status === "DISMISSED").length };
  return <div className="space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-violet-600">MOTIONX · {base === "/admin" ? "Admin" : "Manager"}</p><h1 className="mt-2 text-3xl font-extrabold text-slate-900">Báo cáo tin đăng</h1><p className="mt-2 text-sm text-slate-600">Đối chiếu nội dung tin, chứng cứ và ghi rõ quyết định xử lý cho người gửi.</p></div><button type="button" disabled={loading} onClick={() => void load()} className="inline-flex items-center gap-2 rounded-xl border border-violet-200 px-4 py-2.5 text-sm font-bold text-violet-700 disabled:opacity-50"><RefreshCw size={16} /> Làm mới</button></header>
    <div className="grid gap-3 sm:grid-cols-3">{(["OPEN", "RESOLVED", "DISMISSED"] as const).map(status => <button key={status} type="button" onClick={() => { setFilter(status); setVisibleCount(20); }} aria-pressed={filter === status} className={`rounded-2xl border p-4 text-left ${filter === status ? "border-violet-400 bg-gradient-to-br from-violet-100 to-pink-50" : "border-violet-100 bg-white"}`}><p className="text-sm text-slate-600">{statusLabels[status]}</p><p className="mt-1 text-3xl font-extrabold text-violet-800">{counts[status]}</p></button>)}</div>
    <div className="flex flex-wrap gap-3"><input aria-label="Tìm báo cáo" value={query} onChange={event => { setQuery(event.target.value); setVisibleCount(20); }} placeholder="Tìm tin đăng, người gửi, người bán hoặc nội dung..." className="min-w-0 flex-1 rounded-xl border border-violet-200 bg-white px-4 py-3 text-sm outline-none focus:border-violet-500" /><select aria-label="Lọc trạng thái báo cáo" value={filter} onChange={event => { setFilter(event.target.value); setVisibleCount(20); }} className="rounded-xl border border-violet-200 bg-white px-4 py-3 text-sm"><option value="">Tất cả trạng thái</option>{Object.entries(statusLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></div>
    {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
    {success && <p role="status" className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-700">{success}</p>}
    {loading ? <p className="rounded-2xl bg-white p-8 text-slate-500">Đang tải báo cáo...</p> : visible.length === 0 ? <p className="rounded-2xl border border-dashed border-violet-200 bg-white p-10 text-center text-slate-500">Không có báo cáo phù hợp.</p> : <div className="space-y-4">{visible.slice(0, visibleCount).map(report => {
      const conflict = String(report.reporterId) === String(user?.id) || String(report.sellerId) === String(user?.id);
      return <article key={report.id} className="rounded-2xl border border-violet-100 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap gap-4"><VehicleThumbnail url={report.imageUrl} alt={report.listingTitle} className="h-28 w-36" /><div className="min-w-0 flex-1"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs text-slate-400">Báo cáo #{report.id} · {new Date(report.createdAt).toLocaleString("vi-VN")}</p><h2 className="mt-1 break-words text-lg font-extrabold text-slate-900">{report.listingTitle}</h2></div><span className={`rounded-full px-3 py-1 text-xs font-bold ${report.status === "OPEN" ? "bg-amber-50 text-amber-800" : report.status === "RESOLVED" ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-700"}`}>{statusLabels[report.status] || report.status}</span></div><p className="mt-2 text-xs text-slate-500">Người báo cáo: <b>{report.reporter}</b> · Người bán: <b>{report.seller}</b> · Tin: {report.listingStatus}</p><p className="mt-2 text-sm font-bold text-violet-700">{listingReportReasonLabels[report.reasonCode] || "Lý do khác"}</p></div></div>
        <p className="mt-4 whitespace-pre-wrap break-words rounded-xl bg-violet-50 p-4 text-sm leading-6 text-slate-800">{report.details}</p>
        {report.evidenceUrl && <a href={report.evidenceUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-violet-700 hover:underline"><ExternalLink size={14} /> Xem chứng cứ người dùng gửi</a>}
        {report.status !== "OPEN" && <div className="mt-4 rounded-xl border border-emerald-100 bg-emerald-50 p-4 text-sm"><p className="font-bold text-emerald-900">{report.resolution === "HIDE" ? "Đã ẩn tin" : report.resolution === "ACKNOWLEDGE" ? "Đã ghi nhận" : "Đã bỏ qua"} · {report.resolvedBy || "Nhân sự"} · {report.resolvedAt ? new Date(report.resolvedAt).toLocaleString("vi-VN") : ""}</p><p className="mt-2 whitespace-pre-wrap text-slate-700">{report.resolutionNote}</p></div>}
        <div className="mt-4 flex flex-wrap gap-2"><button type="button" onClick={() => setExpanded(expanded === report.id ? null : report.id)} className="rounded-xl border border-violet-200 px-4 py-2.5 text-sm font-bold text-violet-700 hover:bg-violet-50">{expanded === report.id ? "Thu gọn tin" : "Xem đầy đủ tin"}</button>{report.listingStatus === "PUBLISHED" && <Link to={`/listing/${report.listingPublicId}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-xl border border-violet-200 px-4 py-2.5 text-sm font-bold text-violet-700 hover:bg-violet-50">Mở trang tin <ExternalLink size={14} /></Link>}
          {report.status === "OPEN" && !conflict && <>{report.listingStatus === "PUBLISHED" ? <button type="button" onClick={() => begin(report, "HIDE")} className="rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2.5 text-sm font-bold text-white">Ẩn tin vi phạm</button> : <button type="button" onClick={() => begin(report, "ACKNOWLEDGE")} className="rounded-xl border border-emerald-200 px-4 py-2.5 text-sm font-bold text-emerald-700">Ghi nhận tin đã ngừng hiển thị</button>}<button type="button" onClick={() => begin(report, "DISMISS")} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-600">Bỏ qua kèm lý do</button></>}
          {report.status === "OPEN" && conflict && <span className="self-center text-xs text-amber-700">Báo cáo liên quan đến bạn cần nhân sự khác xử lý.</span>}</div>
        {expanded === report.id && <div className="mt-5 border-t border-violet-100 pt-5"><ListingModerationDetail publicId={report.listingPublicId} sellerUsername={report.seller} /></div>}
      </article>;
    })}</div>}
    {visible.length > visibleCount && <button type="button" onClick={() => setVisibleCount(count => count + 20)} className="mx-auto block rounded-xl border border-violet-200 px-5 py-2.5 text-sm font-bold text-violet-700">Xem thêm báo cáo</button>}
    {decision && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-4"><form onSubmit={resolve} role="dialog" aria-modal="true" aria-labelledby="report-decision-title" className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[26px] bg-white p-6 shadow-2xl"><div className="flex items-start justify-between"><div><p className="text-xs font-bold uppercase tracking-[.15em] text-violet-600">Xử lý báo cáo #{decision.report.id}</p><h2 id="report-decision-title" className="mt-1 text-xl font-extrabold text-slate-900"><ShieldCheck size={20} className="mr-2 inline text-violet-600" />{actionLabels[decision.action]}</h2></div><button type="button" onClick={() => setDecision(null)} disabled={busy} aria-label="Đóng" className="rounded-full p-2 text-slate-500"><X size={20} /></button></div><p className="mt-3 text-sm text-slate-600">{decision.report.listingTitle}</p>{decision.action === "HIDE" && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Tin sẽ bị ẩn và mọi báo cáo đang chờ về cùng tin sẽ được xử lý.</p>}<label className="mt-5 block text-sm font-bold text-slate-800">Ghi chú kết quả <span className="text-pink-600">*</span><textarea required minLength={10} maxLength={2000} rows={5} value={note} onChange={event => setNote(event.target.value)} placeholder="Nêu căn cứ, nội dung đã kiểm tra và quyết định để người gửi hiểu kết quả..." className="mt-2 w-full resize-y rounded-xl border border-violet-200 p-3 font-normal outline-none focus:border-violet-500" /></label>{error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}<div className="mt-5 flex justify-end gap-3"><button type="button" onClick={() => setDecision(null)} disabled={busy} className="rounded-xl border border-violet-200 px-4 py-2.5 text-sm font-bold text-violet-700">Hủy</button><button disabled={busy || note.trim().length < 10} className="rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy ? "Đang lưu..." : "Xác nhận xử lý"}</button></div></form></div>}
  </div>;
}
