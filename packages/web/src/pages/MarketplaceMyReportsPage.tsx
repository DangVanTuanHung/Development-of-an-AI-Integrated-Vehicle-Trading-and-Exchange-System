import { ArrowLeft, ExternalLink, Flag, RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useAuth } from "@ebike/shared-code/hooks";
import {
  listingReportEvidenceUrl, listingReportReasonLabels, listingReportResolutionLabels, listingReportStatusLabels,
  type MarketplaceListingReport,
} from "../../../shared-code/src/utils/marketplaceListingReport";
import { marketplaceAPI } from "../services/marketplace";

const publicStatuses = new Set(["PUBLISHED", "RESERVED", "SOLD", "EXCHANGED"]);
const badge: Record<MarketplaceListingReport["status"], string> = {
  OPEN: "bg-amber-50 text-amber-800", RESOLVED: "bg-emerald-50 text-emerald-700", DISMISSED: "bg-slate-100 text-slate-700",
};

export default function MarketplaceMyReportsPage() {
  const { isAuthenticated, isBootstrapping, user } = useAuth();
  const location = useLocation();
  if (isBootstrapping) return <main className="min-h-screen p-8 pt-32" role="status">Đang kiểm tra phiên đăng nhập...</main>;
  if (!isAuthenticated) return <main className="min-h-screen p-8 pt-32">
    <h1 className="text-2xl font-bold">Báo cáo của tôi</h1>
    <Link to="/auth" state={{ from: location.pathname + location.search }} className="mt-4 inline-block font-semibold text-violet-700">Đăng nhập để xem báo cáo</Link>
  </main>;
  return <ReportHistory key={String(user?.id ?? "signed-in")} />;
}

function ReportHistory() {
  const [search, setSearch] = useSearchParams();
  const selected = search.get("report");
  const [status, setStatus] = useState("");
  const [reports, setReports] = useState<MarketplaceListingReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const selectedCard = useRef<HTMLElement>(null);
  const visible = reports.filter(report => !status || report.status === status || String(report.id) === selected);
  const missing = selected && !loading && !error && !reports.some(report => String(report.id) === selected);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError("");
    void marketplaceAPI.myReports(controller.signal).then(items => {
      if (!controller.signal.aborted) setReports(items);
    }).catch(() => {
      if (!controller.signal.aborted) setError("Không thể tải báo cáo của bạn. Hãy thử lại.");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [version]);
  useEffect(() => {
    if (!loading && selectedCard.current) {
      selectedCard.current.focus({ preventScroll: true });
      selectedCard.current.scrollIntoView({ block: "center" });
    }
  }, [selected, loading]);

  return <main className="min-h-screen bg-[#faf7ff] px-5 pb-20 pt-32 sm:px-8">
    <div className="mx-auto max-w-5xl">
      <Link to="/products" className="inline-flex items-center gap-2 text-sm font-bold text-violet-700"><ArrowLeft size={17} /> Trở về tin đăng</Link>
      <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl font-extrabold text-slate-900">Báo cáo của tôi</h1>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Lọc trạng thái báo cáo" className="rounded-xl border border-violet-100 bg-white p-2" value={status} onChange={event => { setStatus(event.target.value); setSearch({}, { replace: true }); }}>
            <option value="">Tất cả trạng thái</option>
            {Object.entries(listingReportStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <button type="button" onClick={() => setVersion(value => value + 1)} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-violet-200 px-4 py-2 text-sm font-bold text-violet-700 disabled:opacity-50"><RefreshCw size={16} /> Làm mới</button>
        </div>
      </div>
      {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {missing && <p role="status" className="mt-5 rounded-xl bg-violet-50 p-4 text-sm">Không tìm thấy báo cáo trong tài khoản này.</p>}
      {loading ? <p className="mt-6 rounded-2xl bg-white p-8 text-slate-500" role="status">Đang tải báo cáo...</p>
        : visible.length ? <div className="mt-6 space-y-4">{visible.map(report => {
          const active = String(report.id) === selected;
          const evidence = listingReportEvidenceUrl(report.evidenceUrl);
          return <article key={report.id} ref={active ? selectedCard : undefined} tabIndex={active ? -1 : undefined}
            className={`rounded-2xl border bg-white p-5 shadow-sm sm:p-6 ${active ? "border-violet-500" : "border-violet-100"}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><p className="text-xs text-slate-500">Báo cáo #{report.id} · {new Date(report.createdAt).toLocaleString("vi-VN")}</p>
                <h2 className="mt-1 text-lg font-bold text-slate-900">{report.listingTitle}</h2></div>
              <span className={`rounded-full px-3 py-1.5 text-xs font-bold ${badge[report.status]}`}>{listingReportStatusLabels[report.status]}</span>
            </div>
            <p className="mt-3 text-sm font-bold text-violet-700">{listingReportReasonLabels[report.reasonCode] || "Lý do khác"}</p>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-700">{report.details}</p>
            {evidence && <a href={evidence} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-violet-700"><ExternalLink size={14} /> Chứng cứ đã gửi</a>}
            {report.status !== "OPEN" && <div className="mt-4 rounded-xl bg-violet-50 p-4 text-sm">
              <p className="font-bold text-violet-900">{report.resolution ? listingReportResolutionLabels[report.resolution] : "Kết quả xử lý"}</p>
              <p className="mt-1 whitespace-pre-wrap break-words text-slate-700">{report.resolutionNote}</p>
              {report.resolvedAt && <p className="mt-2 text-xs text-slate-500">Xử lý lúc {new Date(report.resolvedAt).toLocaleString("vi-VN")}</p>}
            </div>}
            {publicStatuses.has(report.listingStatus) && <Link to={`/listing/${report.listingPublicId}`} className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-violet-700">Xem tin đăng <ExternalLink size={14} /></Link>}
          </article>;
        })}</div> : !error && <div className="mt-6 rounded-3xl border border-violet-100 bg-white p-12 text-center">
          <Flag size={36} className="mx-auto text-violet-300" /><p className="mt-3 font-bold text-slate-800">{reports.length ? "Không có báo cáo theo trạng thái đã chọn" : "Bạn chưa gửi báo cáo nào"}</p>
        </div>}
    </div>
  </main>;
}
