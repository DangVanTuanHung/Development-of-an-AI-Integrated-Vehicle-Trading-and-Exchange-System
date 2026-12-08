import { Flag, ShieldAlert, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { listingReportLink, type ListingReportResult } from "../../../shared-code/src/utils/marketplaceListingReport";
import {
  listingReportReasonLabels,
  marketplaceAPI,
  type ListingReportReason,
  type MarketplaceListingReport,
} from "../services/marketplace";

type Props = { listingId: string; listingTitle: string; onClose: () => void };

export default function MarketplaceReportDialog({ listingId, listingTitle, onClose }: Props) {
  const [reasonCode, setReasonCode] = useState<ListingReportReason>("WRONG_INFORMATION");
  const [details, setDetails] = useState("");
  const [evidenceUrl, setEvidenceUrl] = useState("");
  const [existing, setExisting] = useState<MarketplaceListingReport | null>(null);
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState<ListingReportResult | null>(null);
  const [error, setError] = useState("");
  const firstField = useRef<HTMLSelectElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    firstField.current?.focus();
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") closeRef.current(); };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, []);
  useEffect(() => {
    let active = true;
    void marketplaceAPI.myReports().then(items => {
      if (active) setExisting(items.find(item => item.listingPublicId === listingId && item.status === "OPEN") || null);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [listingId]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving || details.trim().length < 10) return;
    setSaving(true); setError("");
    try {
      const result = await marketplaceAPI.reportListing(listingId, {
        reasonCode,
        details: details.trim(),
        evidenceUrl: evidenceUrl.trim() || undefined,
      });
      setSubmitted(result);
    } catch (failure: unknown) {
      const response = failure as { response?: { data?: { message?: string; detail?: string } } };
      setError(response.response?.data?.message || response.response?.data?.detail || "Không thể gửi báo cáo lúc này. Vui lòng thử lại.");
    } finally { setSaving(false); }
  };

  return <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/65 p-4" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div role="dialog" aria-modal="true" aria-labelledby="report-dialog-title" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-[28px] bg-white p-6 shadow-2xl sm:p-8">
      <div className="flex items-start justify-between gap-3">
        <div><p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[.16em] text-violet-600"><ShieldAlert size={16} /> MOTIONX · An toàn cộng đồng</p><h2 id="report-dialog-title" className="mt-2 text-2xl font-extrabold text-slate-900">Báo cáo tin đăng</h2><p className="mt-1 text-sm text-slate-600">{listingTitle}</p></div>
        <button type="button" onClick={onClose} aria-label="Đóng form báo cáo" className="rounded-full p-2 text-slate-500 hover:bg-violet-50"><X size={21} /></button>
      </div>
      {submitted ? <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-900"><p className="font-extrabold">{submitted.duplicate ? "Tin này đã được bạn báo cáo" : "Đã gửi báo cáo"}</p><p className="mt-2">Bạn có thể theo dõi kết quả xử lý trong mục Báo cáo của tôi.</p><div className="mt-4 flex flex-wrap gap-3"><Link to={listingReportLink(submitted.reportId)} className="rounded-xl bg-emerald-700 px-4 py-2.5 font-bold text-white">Xem báo cáo của tôi</Link><button type="button" onClick={onClose} className="rounded-xl border border-emerald-300 px-4 py-2.5 font-bold">Đóng</button></div></div>
        : existing ? <div className="mt-6 rounded-2xl border border-violet-200 bg-violet-50 p-5 text-sm text-violet-900"><p className="font-extrabold">Tin này đã được bạn báo cáo</p><p className="mt-2">Báo cáo gửi ngày {new Date(existing.createdAt).toLocaleDateString("vi-VN")} đang chờ xử lý.</p><Link to={listingReportLink(existing.id)} className="mt-4 inline-block font-bold underline">Xem trạng thái báo cáo →</Link></div>
        : <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block text-sm font-bold text-slate-800">Loại vi phạm <span className="text-pink-600">*</span><select ref={firstField} value={reasonCode} onChange={event => setReasonCode(event.target.value as ListingReportReason)} className="mt-2 w-full rounded-xl border border-violet-200 bg-white px-4 py-3 font-normal text-slate-900 outline-none focus:border-violet-500">{Object.entries(listingReportReasonLabels).map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select></label>
          <label className="block text-sm font-bold text-slate-800">Mô tả cụ thể <span className="text-pink-600">*</span><textarea required minLength={10} maxLength={2000} rows={5} value={details} onChange={event => setDetails(event.target.value)} placeholder="Nêu chi tiết nội dung sai lệch, dấu hiệu vi phạm và vị trí bạn phát hiện trong tin..." className="mt-2 w-full resize-y rounded-xl border border-violet-200 px-4 py-3 font-normal text-slate-900 outline-none focus:border-violet-500" /><span className="mt-1 block text-right text-xs font-normal text-slate-400">{details.length}/2000 ký tự · tối thiểu 10 ký tự</span></label>
          <label className="block text-sm font-bold text-slate-800">Đường dẫn chứng cứ <span className="font-normal text-slate-400">(nếu có)</span><input type="url" maxLength={1000} value={evidenceUrl} onChange={event => setEvidenceUrl(event.target.value)} placeholder="https://..." className="mt-2 w-full rounded-xl border border-violet-200 px-4 py-3 font-normal text-slate-900 outline-none focus:border-violet-500" /></label>
          <p className="rounded-xl bg-violet-50 px-4 py-3 text-xs leading-5 text-violet-900">Báo cáo được gửi cho admin và manager. Kết quả xử lý sẽ hiện tại mục Báo cáo của tôi.</p>
          {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
          <div className="flex flex-wrap justify-end gap-3"><button type="button" onClick={onClose} className="rounded-xl border border-violet-200 px-5 py-3 text-sm font-bold text-violet-700">Hủy</button><button disabled={saving || details.trim().length < 10} className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-3 text-sm font-bold text-white disabled:opacity-50"><Flag size={17} /> {saving ? "Đang gửi..." : "Gửi báo cáo"}</button></div>
        </form>}
    </div>
  </div>;
}
