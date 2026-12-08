import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { CalendarCheck, CalendarDays, Check, Clock3, Download, FileDown, LoaderCircle, MapPin, MessageCircle, Phone, Plus, RefreshCw, Sparkles, X } from "lucide-react";
import { useAuth } from "@ebike/shared-code/hooks";
import { marketplaceAPI, type MarketplaceListing } from "../services/marketplace";
import ViewingMap from "../components/ViewingMap";
import ViewingMeetingSuggestions from "../components/ViewingMeetingSuggestions";
import ViewingVehicleImage from "../components/ViewingVehicleImage";
import { downloadViewingCalendar, rejectionLabels, viewingAPI, viewingInputDate, viewingIsoDate, viewingStatus, viewingTask, viewingWindow, type AvailabilityInput, type RejectionReason, type ViewingDetail, type ViewingSummary } from "../services/viewings";
import "../styles/vehicle-viewings.css";

const closed = new Set(["CANCELLED", "EXPIRED", "COMPLETED", "NO_SHOW"]);
const message = (error: unknown) => error instanceof Error ? error.message : "Thao tác chưa hoàn tất. Hãy thử lại.";
type LocalSlot = { startsAt: string; endsAt: string; preferred: boolean };
const initialSlot = (): LocalSlot => {
  const day = viewingInputDate(new Date(Date.now() + 86400000).toISOString()).slice(0, 10);
  return { startsAt: day + "T09:00", endsAt: day + "T12:00", preferred: false };
};
const slotEndMin = (start: string, duration: number) => {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(start)) return undefined;
  const startMs = Date.parse(start + "+07:00");
  return Number.isFinite(startMs) ? viewingInputDate(new Date(startMs + duration * 60000).toISOString()) : undefined;
};

export default function VehicleViewingsPage() {
  const { isAuthenticated, user } = useAuth();
  const [params, setParams] = useSearchParams();
  const requestId = params.get("request") || "";
  const listingId = params.get("listing") || "";
  const exchangeId = params.get("exchange") || "";
  const navigate = useNavigate();
  const currentId = useRef(requestId); currentId.current = requestId;
  const busyRef = useRef(false);
  const [items, setItems] = useState<ViewingSummary[]>([]);
  const [detail, setDetail] = useState<ViewingDetail | null>(null);
  const [listing, setListing] = useState<MarketplaceListing | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState<{ text: string; error: boolean } | null>(null);
  const [busy, setBusy] = useState("");
  const [editorVersion, setEditorVersion] = useState(0);
  const [duration, setDuration] = useState(60);
  const [createNote, setCreateNote] = useState("");
  const [changeAction, setChangeAction] = useState<"cancel" | "reschedule" | null>(null);
  const [changeNote, setChangeNote] = useState("");
  const [rejectId, setRejectId] = useState("");
  const [reason, setReason] = useState<RejectionReason>("TIME");
  const [rejectionNote, setRejectionNote] = useState("");
  const [outcomeChoice, setOutcomeChoice] = useState<"COMPLETED" | "NO_SHOW">("COMPLETED");
  const [outcomeNote, setOutcomeNote] = useState("");
  const [negotiationNote, setNegotiationNote] = useState("");

  const refreshList = async () => setItems(await viewingAPI.list());
  useEffect(() => {
    if (!isAuthenticated) { setLoading(false); return; }
    let active = true;
    setLoading(true); setError(""); setFeedback(null); setDetail(null); setListing(null); setRejectId(""); setChangeAction(null);
    const load = async () => {
      try {
        const [requests, data] = await Promise.all([
          viewingAPI.list(),
          requestId ? viewingAPI.detail(requestId) : listingId ? marketplaceAPI.detail(listingId) : Promise.resolve(null),
        ]);
        if (!active) return; setItems(requests);
        if (requestId) {
          if (active) setDetail(data as ViewingDetail);
        } else if (listingId) {
          if (active) setListing(data as MarketplaceListing);
        }
      } catch (err) { if (active) setError(message(err)); }
      finally { if (active) setLoading(false); }
    };
    void load();
    const sync = () => {
      if (busyRef.current || !active || document.visibilityState !== "visible") return;
      void viewingAPI.list().then(data => { if (active) setItems(data); }).catch(() => undefined);
      if (requestId) void viewingAPI.detail(requestId).then(data => {
        if (active && !busyRef.current) setDetail(current => !current || data.revision >= current.revision ? data : current);
      }).catch(() => undefined);
    };
    const poll = window.setInterval(sync, 15000);
    window.addEventListener("focus", sync);
    return () => { active = false; window.clearInterval(poll); window.removeEventListener("focus", sync); };
  }, [isAuthenticated, requestId, listingId]);

  const run = async (key: string, action: () => Promise<ViewingDetail>, resetEditor = false, successMessage?: string) => {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(key); setError(""); setFeedback(null);
    try {
      const value = await action();
      if (!currentId.current || currentId.current === value.publicId) {
        setDetail(value); setRejectId(""); setChangeAction(null);
        if (resetEditor) setEditorVersion(v => v + 1);
        if (successMessage) setFeedback({ error: false, text: successMessage + (value.status === "PROPOSED" ? " Điểm gặp đã được hai bên đồng ý. Hãy xác nhận phương án cuối để chốt lịch." : " Đang chờ đối phương đồng ý điểm gặp này.") });
      }
      if (key === "create") setParams({ request: value.publicId });
      void refreshList().catch(() => undefined);
    } catch (err) { setError(message(err)); if (successMessage) setFeedback({ error: true, text: "Chưa gửi được điểm gặp. " + message(err) }); }
    finally { busyRef.current = false; setBusy(""); }
  };
  const chat = async () => {
    if (!detail) return;
    setBusy("chat"); busyRef.current = true; setError("");
    try { const result = await viewingAPI.conversation(detail.publicId); navigate("/messages?conversation=" + encodeURIComponent(result.publicId)); }
    catch (err) { setError(message(err)); }
    finally { busyRef.current = false; setBusy(""); }
  };
  const downloadPdf = async () => {
    if (!detail) return;
    setBusy("pdf"); busyRef.current = true; setError("");
    try {
      const blob = await viewingAPI.pdf(detail.publicId);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url; link.download = `motionx-lich-xem-xe-${detail.publicId}.pdf`;
      document.body.appendChild(link); link.click(); link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) { setError(message(err)); }
    finally { busyRef.current = false; setBusy(""); }
  };
  const bothReady = detail && [detail.buyerId, detail.sellerId].every(id => detail.availability.some(slot => slot.userId === id));
  const sharedLocations = detail?.locations.filter(location => location.buyerAccepted && location.sellerAccepted) || [];
  const isOpen = detail && !closed.has(detail.status) && detail.status !== "CONFIRMED";
  const pending = detail?.proposals.filter(proposal => proposal.status === "PENDING") || [];
  const hasMyConfirmation = !!detail && pending.some(proposal => detail.myRole === "BUYER" ? proposal.buyerAccepted : proposal.sellerAccepted);
  const task = detail ? viewingTask(detail, detail) : null;
  const myAvailability = detail?.availability.some(slot => slot.userId === Number(user?.id));
  const step = detail?.status === "CONFIRMED" || detail?.status === "COMPLETED" || detail?.status === "NO_SHOW" ? 4 : pending.length ? 3 : bothReady ? 2 : 1;
  const stageMessage = detail?.myRole === "SELLER" && !myAvailability
    ? "Người mua đã gửi lịch rảnh. Chọn các khung giờ bạn có thể cho xem xe và địa điểm chấp nhận để hệ thống tìm lịch chung."
    : !bothReady ? "Đã gửi yêu cầu. Bạn có thể cập nhật giờ rảnh trong khi chờ người bán phản hồi."
    : pending.length ? task?.hint + " Lịch chỉ được chốt khi cả hai đồng ý cùng một phương án."
    : task?.actionNeeded ? task.hint
    : "Hai bên đã gửi giờ rảnh. Hệ thống tìm giờ chung trước; địa điểm chưa thống nhất sẽ được nêu riêng.";
  const old = detail?.proposals.filter(proposal => proposal.status !== "PENDING" && proposal.status !== "CONFIRMED") || [];

  return <div className="viewing-page">
    {feedback && <aside className={"viewing-feedback" + (feedback.error ? " viewing-feedback--error" : "")} role={feedback.error ? "alert" : "status"} aria-live="polite">
      <div><strong>{feedback.error ? "Chưa gửi được đề xuất" : "Đã cập nhật điểm gặp"}</strong><p>{feedback.text}</p></div>
      <button type="button" aria-label="Đóng thông báo điểm gặp" onClick={() => setFeedback(null)}><X size={18} /></button>
    </aside>}
    <div className="viewing-shell">
    <header className="viewing-heading"><div><span className="viewing-eyebrow"><CalendarDays size={16} />MOTIONX · LỊCH XEM XE</span>
      <h1>Đặt lịch xem xe</h1><p>Cả hai chọn khoảng thời gian và địa điểm. AI giúp tìm phương án, điều chỉnh ngày hẹn và thương lượng đến khi cùng thống nhất.</p></div>
      <div className="viewing-actions"><Link to="/products" className="viewing-secondary">Tìm xe để đặt lịch</Link>
        {isAuthenticated && <><Link to="/notifications" className="viewing-secondary">Thông báo lịch hẹn</Link><Link to="/appointments" className="viewing-secondary">Lịch xem xe trước đây</Link></>}</div></header>
    {isAuthenticated && <ol className="viewing-steps viewing-flow" aria-label="Quy trình đặt lịch">{["Chọn lịch", "AI đề xuất", "Xác nhận", "Chốt lịch"].map((text, index) => <li key={text} aria-current={index + 1 === step ? "step" : undefined} className={index + 1 <= step ? "is-done" : ""}><span>{index + 1}</span>{text}</li>)}</ol>}
    {!isAuthenticated ? <section className="viewing-empty"><CalendarDays size={42} /><h2>Đăng nhập để đặt và quản lý lịch xem xe</h2>
      <p>Lịch rảnh và địa điểm gặp chỉ hiển thị cho người mua và người bán trong yêu cầu.</p><Link to="/auth" state={{ from: "/viewings" + (listingId ? "?listing=" + listingId : requestId ? "?request=" + requestId : "") }} className="viewing-primary">Đăng nhập</Link></section>
    : <div className="viewing-layout">
      <aside className="viewing-sidebar" aria-label="Danh sách lịch xem xe"><div className="viewing-sidebar__heading"><h2>Lịch của bạn <span>{items.length}</span></h2>
        <button type="button" className="viewing-icon" aria-label="Làm mới danh sách lịch" onClick={() => void refreshList().catch(err => setError(message(err)))}><RefreshCw size={18} /></button></div>
        {items.length ? <div className="viewing-request-list">{items.map(item => { const itemTask = viewingTask(item, detail || undefined); return <button type="button" key={item.publicId} onClick={() => setParams({ request: item.publicId })}
          className={"viewing-request-item " + (requestId === item.publicId ? "is-active " : "") + (itemTask.actionNeeded ? "needs-action" : "")}>
          <span className="viewing-request-vehicle"><ViewingVehicleImage image={item.listingImageUrl} title={item.listingTitle} compact /><span className="viewing-request-vehicle__copy"><span className="viewing-role">{item.myRole === "BUYER" ? "Bạn là người mua" : "Bạn là người bán"}</span><strong>{item.listingTitle}</strong></span></span>
          <span className={"viewing-status status-" + item.status}>{itemTask.label}</span>
          {itemTask.hint && <small className="viewing-request-hint">{itemTask.hint}</small>}
          {item.startsAt && item.endsAt && <small><Clock3 size={13} />{viewingWindow(item.startsAt, item.endsAt)}</small>}
        </button>; })}</div> : <p className="viewing-muted">Chưa có yêu cầu xem xe. Hãy mở một tin đăng để gửi lịch rảnh cho người bán.</p>}
      </aside>
      <div className="viewing-content" aria-busy={!!busy || loading}>
        {error && <div role="alert" className="viewing-alert">{error}</div>}
        {loading ? <div className="viewing-empty" role="status"><LoaderCircle className="viewing-spinner" />Đang lấy lịch xem xe...</div>
        : detail ? <>
          <section className="viewing-card viewing-detail-heading"><div className="viewing-vehicle-heading"><Link to={"/listing/" + detail.listingPublicId} className="viewing-vehicle-heading__photo" aria-label={"Xem tin xe " + detail.listingTitle}><ViewingVehicleImage image={detail.listingImageUrl} title={detail.listingTitle} /></Link><div className="viewing-vehicle-heading__copy"><span className={"viewing-status status-" + detail.status}>{task?.label || viewingStatus[detail.status]}</span>
            <Link to={"/listing/" + detail.listingPublicId}><h2>{detail.listingTitle}</h2></Link>
            {detail.listingPrice != null && <p className="viewing-vehicle-price">{detail.listingPrice.toLocaleString("vi-VN")} ₫</p>}
            <div className="viewing-detail-meta"><span><Clock3 size={15} />{detail.durationMinutes} phút · Giờ Việt Nam (UTC+7)</span>{detail.listingProvince && <span><MapPin size={15} />{detail.listingProvince}</span>}</div>
            <Link to={"/listing/" + detail.listingPublicId} className="viewing-vehicle-link">Xem tin đăng xe ↗</Link></div></div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">{[
              { label: "Người mua", name: detail.buyerName, phone: detail.buyerPhone },
              { label: "Người bán", name: detail.sellerName, phone: detail.sellerPhone },
            ].map(person => <div key={person.label} className="rounded-xl border border-violet-100 bg-violet-50/40 px-4 py-3">
              <p className="text-xs font-bold text-violet-600">{person.label}</p><p className="mt-1 font-bold text-slate-800">{person.name}</p>
              {person.phone?.trim() ? <a href={`tel:${person.phone.replace(/[^\d+]/g, "")}`} className="mt-2 inline-flex items-center gap-2 font-bold text-violet-700 hover:underline"><Phone size={16} />{person.phone}</a>
                : <p className="mt-2 text-sm text-slate-500">Chưa cập nhật số điện thoại</p>}
            </div>)}</div>
            {!closed.has(detail.status) && detail.status !== "CONFIRMED" && <p className="viewing-next-step">{stageMessage}</p>}
            {pending.length > 0 && <a className="viewing-primary viewing-confirmation-link" href="#viewing-confirmation">{hasMyConfirmation ? "Xem phương án đang chờ đối phương" : "Đến khung xác nhận lịch ↓"}</a>}
            {detail.buyerNote && <div className="viewing-buyer-note"><strong>Ghi chú của người mua</strong><p>{detail.buyerNote}</p></div>}

            {detail.lastNote && <p className="viewing-note" role="status">{detail.lastNote}</p>}
            <div className="viewing-actions"><button type="button" className="viewing-secondary" onClick={() => void chat()} disabled={!!busy}><MessageCircle size={17} />Nhắn tin thương lượng</button>
              {!closed.has(detail.status) && <><button type="button" className="viewing-text" onClick={() => { setChangeAction("reschedule"); setChangeNote(""); }}>Đổi lịch</button><button type="button" className="viewing-danger-text" onClick={() => { setChangeAction("cancel"); setChangeNote(""); }}>Hủy yêu cầu</button></>}</div>
            {changeAction && <form className="viewing-inline-form" onSubmit={event => { event.preventDefault(); void run(changeAction, () => changeAction === "cancel" ? viewingAPI.cancel(detail.publicId, changeNote) : viewingAPI.reschedule(detail.publicId, changeNote), true); }}>
              <label>Lý do {changeAction === "cancel" ? "hủy" : "đổi"} lịch<textarea value={changeNote} onChange={event => setChangeNote(event.target.value)} maxLength={1000} required rows={2} /></label>
              <p>Đổi lịch sẽ bỏ lịch đã xác nhận; cả hai cần xác nhận lại phương án mới.</p>
              <div className="viewing-actions"><button type="submit" className="viewing-primary" disabled={!!busy}>{changeAction === "cancel" ? "Xác nhận hủy" : "Gửi yêu cầu đổi lịch"}</button><button type="button" className="viewing-secondary" onClick={() => setChangeAction(null)}>Đóng</button></div>
            </form>}
          </section>

          {detail.status === "CONFIRMED" && detail.appointment?.status === "CONFIRMED" && <section className="viewing-confirmed">
            <span className="viewing-confirmed__icon"><CalendarCheck size={30} /></span><div><p>CẢ HAI ĐÃ ĐỒNG Ý</p><h2>Lịch xem xe đã được chốt</h2>
              <strong>{viewingWindow(detail.appointment.startsAt, detail.appointment.endsAt)}</strong><span><MapPin size={18} />{detail.appointment.locationLabel} · {detail.appointment.address}</span>
              <ViewingMap address={detail.appointment.address} label={detail.appointment.locationLabel} latitude={detail.appointment.latitude} longitude={detail.appointment.longitude} />
              <p>Hệ thống sẽ nhắc trong vòng 24 giờ và 1 giờ trước buổi hẹn qua mục thông báo.</p>
              <div className="viewing-actions"><button type="button" className="viewing-primary" onClick={() => void downloadPdf()} disabled={!!busy}><FileDown size={17} />{busy === "pdf" ? "Đang tạo PDF..." : "Tải lịch xem xe (PDF)"}</button>
                <button type="button" className="viewing-secondary" onClick={() => downloadViewingCalendar(detail)}><Download size={17} />Lưu vào lịch của tôi (.ics)</button></div></div>
          </section>}

          {detail.status === "CONFIRMED" && detail.appointment && Date.parse(detail.appointment.endsAt) <= Date.now() && <section className="viewing-card">
            <h2 className="text-xl font-bold">Buổi hẹn đã kết thúc · Cập nhật kết quả</h2>
            <p className="viewing-muted">Giờ hẹn đã qua. Hãy cho đối phương biết buổi xem xe có diễn ra hay không.</p>
            <form className="viewing-inline-form" onSubmit={event => { event.preventDefault(); void run("outcome", () => viewingAPI.outcome(detail.publicId, outcomeChoice, outcomeNote)); }}>
              <label>Kết quả buổi hẹn<select value={outcomeChoice} onChange={event => setOutcomeChoice(event.target.value as "COMPLETED" | "NO_SHOW")} disabled={!!busy}><option value="COMPLETED">Đã xem xe · Hoàn thành</option><option value="NO_SHOW">Buổi hẹn không diễn ra</option></select></label>
              <label>Ghi chú cho đối phương<textarea value={outcomeNote} onChange={event => setOutcomeNote(event.target.value)} required={outcomeChoice === "NO_SHOW"} maxLength={1000} rows={2} disabled={!!busy} /></label>
              <button type="submit" className="viewing-primary mt-4" disabled={!!busy}>Lưu kết quả buổi hẹn</button>
            </form>
          </section>}
          {(detail.status === "COMPLETED" || detail.status === "NO_SHOW") && <section className="viewing-card">
            <h2 className="text-xl font-bold">{viewingStatus[detail.status]}</h2>
            <p className="viewing-muted">Kết quả do {detail.outcomeBy === detail.buyerId ? "người mua" : detail.outcomeBy === detail.sellerId ? "người bán" : "hệ thống trước đây"} cập nhật.</p>
            {detail.outcomeNote && <p className="viewing-buyer-note">{detail.outcomeNote}</p>}
            {detail.appointment?.status === detail.status && <button type="button" className="viewing-secondary mt-4" onClick={() => void downloadPdf()} disabled={!!busy}><FileDown size={17} />Tải lịch xem xe (PDF)</button>}
          </section>}

          <section className="viewing-card"><div className="viewing-section-title"><h2>Thời gian rảnh của hai bên</h2><span>Chỉ lịch chung mới được đề xuất</span></div>
            <div className="viewing-people">{[{ id: detail.buyerId, label: "Người mua", name: detail.buyerName }, { id: detail.sellerId, label: "Người bán", name: detail.sellerName }].map(person => <div key={person.id}>
              <h3>{person.label} <span>{person.name}</span></h3>
              {detail.availability.filter(slot => slot.userId === person.id).length ? <ul>{detail.availability.filter(slot => slot.userId === person.id).map((slot, index) => <li key={index}><Clock3 size={15} /><span>{viewingWindow(slot.startsAt, slot.endsAt)}{slot.preferred && <b>Ưu tiên</b>}</span></li>)}</ul> : <p className="viewing-muted">Chưa cung cấp thời gian rảnh.</p>}
            </div>)}</div>
          </section>

          {isOpen && <section className="viewing-card"><details open={!detail.availability.some(slot => slot.userId === Number(user?.id))}>
            <summary className="viewing-editor-title">{detail.myRole === "SELLER" && !myAvailability ? "Phản hồi yêu cầu của người mua" : "Cập nhật giờ rảnh và địa điểm của bạn"}</summary>
            <AvailabilityForm key={detail.publicId + ":" + editorVersion} detail={detail} myId={Number(user?.id)} duration={detail.durationMinutes} busy={!!busy}
              submitLabel={detail.myRole === "SELLER" ? "Gửi thời gian và địa điểm" : "Cập nhật lựa chọn của tôi"} onSubmit={availability => run("availability", () => viewingAPI.availability(detail.publicId, availability), true)} />
          </details></section>}

          {isOpen && detail.negotiation && detail.negotiation.reason !== "WAITING_PARTICIPANT" && <section className="viewing-negotiation" aria-label="Kết quả thương lượng lịch">
            <span className="viewing-eyebrow"><Sparkles size={16} />{detail.negotiation.aiUsed ? "AI HỖ TRỢ THƯƠNG LƯỢNG" : "KẾT QUẢ ĐỐI CHIẾU LỊCH"}</span>
            <h2>{detail.negotiation.reason === "LOCATION_NOT_AGREED" ? "Có giờ chung · Cần thống nhất địa điểm" : detail.negotiation.reason === "TIME_ADJUSTMENT_REQUIRED" ? detail.negotiation.suggestion.strategy === "NEXT_MONTH" ? "Tháng sau có thể gặp vào những ngày này?" : detail.negotiation.suggestion.strategy === "NEXT_WEEK" ? "Thử những ngày tuần tới được không?" : "Các giờ đề nghị để hai bên thống nhất" : "Tìm giờ thay thế cho hai bên"}</h2>
            <p>{detail.negotiation.message}</p>
            {detail.negotiation.suggestion.requestNote && <p className="viewing-buyer-note"><strong>Mong muốn đã gửi cho AI và đối phương: </strong>{detail.negotiation.suggestion.requestNote}</p>}
            {detail.negotiation.reason === "TIME_ADJUSTMENT_REQUIRED"
              ? <div className="viewing-adjustment-options">{detail.negotiation.suggestion.timeOptions.map((time, index) => {
                  const mineAvailable = detail.myRole === "BUYER" ? time.buyerAvailable : time.sellerAvailable;
                  const selection = detail.negotiation?.suggestion.selectedTime;
                  const selected = selection && Date.parse(selection.startsAt) === Date.parse(time.startsAt) && Date.parse(selection.endsAt) === Date.parse(time.endsAt);
                  const sentByMe = selected && Number(selection.requestedBy) === Number(user?.id);
                  return <article key={time.startsAt} className={selected ? "is-selected" : ""}>
                    <span className="viewing-eyebrow">PHƯƠNG ÁN {index + 1}{selected ? " · ĐANG ĐƯỢC ĐỀ NGHỊ" : ""}</span>
                    <h3><Clock3 size={19} />{viewingWindow(time.startsAt, time.endsAt)}</h3>
                    {time.explanation && <p className="viewing-adjustment-advice">{time.explanation}</p>}
                    <div className="viewing-adjustment-people"><span className={time.buyerAvailable ? "is-free" : "needs-change"}>Người mua: {time.buyerAvailable ? "Đã có giờ rảnh này" : "Cần đồng ý sắp xếp thêm giờ"}</span><span className={time.sellerAvailable ? "is-free" : "needs-change"}>Người bán: {time.sellerAvailable ? "Đã có giờ rảnh này" : "Cần đồng ý sắp xếp thêm giờ"}</span></div>
                    <p>{mineAvailable ? "Bạn đang rảnh vào giờ này. Gửi đề nghị để đối phương cân nhắc sắp xếp." : "Giờ này chưa nằm trong lịch rảnh bạn đã nhập. Chỉ nhận nếu bạn có thể sắp xếp; hệ thống chỉ thêm giờ cho chính bạn."}</p>
                    <button type="button" className="viewing-primary" disabled={!!busy || !!sentByMe}
                      onClick={() => void run("time-adjustment", () => viewingAPI.acceptAdjustment(detail.publicId, time.startsAt, time.endsAt, detail.revision), true)}>
                      {sentByMe ? "Đã gửi · Chờ đối phương" : mineAvailable ? "Đề nghị đối phương chọn giờ này" : "Tôi có thể sắp xếp giờ này"}
                    </button>
                  </article>;
                })}</div>
              : detail.negotiation.suggestion.timeOptions.length > 0 && <ul className="viewing-common-times">{detail.negotiation.suggestion.timeOptions.map(time => {
                  const selection = detail.negotiation?.suggestion.selectedTime;
                  const selected = selection && Date.parse(selection.startsAt) === Date.parse(time.startsAt) && Date.parse(selection.endsAt) === Date.parse(time.endsAt);
                  return <li key={time.startsAt}><Clock3 size={17} /><strong>{viewingWindow(time.startsAt, time.endsAt)}</strong><span>{selected ? "Giờ đã chọn · Chưa chốt lịch" : "Giờ chung · Chưa chọn"}</span>
                    <button type="button" className="viewing-secondary" disabled={!!busy || !!selected}
                      onClick={() => void run("time-adjustment", () => viewingAPI.acceptAdjustment(detail.publicId, time.startsAt, time.endsAt, detail.revision), true)}>
                      {selected ? "Đã chọn giờ này" : "Chọn giờ này"}
                    </button></li>;
                })}</ul>}
            {detail.negotiation.reason === "LOCATION_NOT_AGREED" && <ViewingMeetingSuggestions key={detail.publicId} detail={detail} myId={Number(user?.id)} busy={!!busy}
              onPropose={(input, label) => run("meeting-place", () => viewingAPI.proposeLocation(detail.publicId, input), true, `Đã gửi đề xuất “${label}”.`)} />}
            {detail.negotiation.reason === "LOCATION_NOT_AGREED" && <><h3 className="viewing-existing-places-title">Các địa điểm hai bên đã nhập</h3><div className="viewing-negotiation-places">{detail.locations.map(place => {
              const mine = detail.myRole === "BUYER" ? place.buyerAccepted : place.sellerAccepted;
              const theirs = detail.myRole === "BUYER" ? place.sellerAccepted : place.buyerAccepted;
               return <article key={place.id}><div><strong>{place.label}</strong><p>{place.address}</p><small>{mine ? "Bạn đã chấp nhận" : "Bạn chưa chấp nhận"} · {theirs ? "Đối phương đã chấp nhận" : "Chờ đối phương chấp nhận"}</small><ViewingMap address={place.address} label={place.label} latitude={place.latitude} longitude={place.longitude} /></div>
                <button type="button" className="viewing-secondary" disabled={!!busy || mine || !myAvailability}
                  onClick={() => void run("availability", () => viewingAPI.availability(detail.publicId, {
                    slots: detail.availability.filter(slot => slot.userId === Number(user?.id)).map(({ startsAt, endsAt, preferred }) => ({ startsAt, endsAt, preferred })),
                    locations: [], acceptedLocationIds: [...new Set([...detail.locations.filter(location => detail.myRole === "BUYER" ? location.buyerAccepted : location.sellerAccepted).map(location => location.id), place.id])],
                    shareLocations: true
                  }), true)}>{mine ? "Đã chấp nhận" : "Tôi đồng ý điểm gặp này"}</button></article>;
            })}</div></>}
            <p className="viewing-hint">{detail.negotiation.reason === "LOCATION_NOT_AGREED" ? "Chọn một địa điểm gợi ý hoặc đồng ý điểm hai bên đã nhập. Sau khi cả hai chấp nhận cùng một địa điểm, hệ thống sẽ tạo phương án để hai bên xác nhận giờ và nơi gặp." : "Chọn một giờ đề nghị bên trên. Khi đối phương nhận giờ và địa điểm được thống nhất, cả hai sẽ xác nhận phương án cuối để chốt lịch."}</p>
          </section>}

          {isOpen && <section className="viewing-card viewing-ai-mediator">
            <span className="viewing-eyebrow"><Sparkles size={16} />CÙNG AI THƯƠNG LƯỢNG</span>
            <h2>Hai bên muốn điều chỉnh lịch thế nào?</h2>
            <p>AI xem khoảng rảnh và địa điểm của cả hai, rồi đề nghị các ngày giờ cụ thể. Bạn có thể giữ giờ của một bên, thử tuần tới hoặc cùng cân nhắc tháng sau.</p>
            {!bothReady && <p className="viewing-hint">Chờ cả người mua và người bán gửi khoảng thời gian, địa điểm trước khi AI đề xuất.</p>}
            {bothReady && !sharedLocations.length && <p className="viewing-hint">Địa điểm chưa thống nhất sẽ được nêu riêng. AI chỉ cân nhắc các điểm hai bên đã nhập.</p>}
            <label className="viewing-create-note">Bạn muốn nhắn gì khi thương lượng?
              <textarea value={negotiationNote} onChange={event => setNegotiationNote(event.target.value)} maxLength={500} rows={2} disabled={!!busy} placeholder="Ví dụ: Tuần này tôi bận, liệu có thể giữ buổi sáng và dời sang đầu tháng sau không?" />
            </label>
            <div className="viewing-actions mt-4">
              <button type="button" className="viewing-primary" disabled={!!busy || !bothReady || !!pending.length}
                onClick={() => void run("suggest", () => viewingAPI.suggest(detail.publicId, { strategy: "BALANCED", note: negotiationNote }))}><Sparkles size={17} />{busy === "suggest" ? "AI đang cân nhắc..." : "AI đề nghị giờ phù hợp"}</button>
              <button type="button" className="viewing-secondary" disabled={!!busy || !bothReady}
                onClick={() => void run("suggest", () => viewingAPI.suggest(detail.publicId, { strategy: "NEXT_WEEK", note: negotiationNote }))}>Có thể hẹn tuần tới không?</button>
              <button type="button" className="viewing-secondary" disabled={!!busy || !bothReady}
                onClick={() => void run("suggest", () => viewingAPI.suggest(detail.publicId, { strategy: "NEXT_MONTH", note: negotiationNote }))}>Cân nhắc lịch tháng sau</button>
            </div>
            {pending.length > 0 && <p className="viewing-muted">Nếu chuyển sang tuần tới hoặc tháng sau, phương án hiện tại sẽ được thay thế. Cả hai cần xác nhận lại lịch mới.</p>}
          </section>}

          {pending.length > 0 && <section id="viewing-confirmation" className={"viewing-proposals viewing-confirmation-panel " + (hasMyConfirmation ? "is-waiting" : "needs-confirmation")} aria-label="Xác nhận lịch xem xe">
            <div className="viewing-confirmation-heading"><span className="viewing-eyebrow">BƯỚC XÁC NHẬN LỊCH</span>
              <h2>{hasMyConfirmation ? "Bạn đã chọn lịch · Chờ đối phương" : "Bạn cần chọn và xác nhận một phương án"}</h2>
              <p>Có {pending.length} phương án phù hợp. Xem giờ và địa điểm, rồi bấm <strong>Đồng ý lịch này</strong> ở phương án bạn chọn. Lịch chỉ chốt khi <strong>cả người mua và người bán đồng ý cùng một phương án</strong>.</p>
            </div>{pending.map((proposal, index) => {
            const expired = proposal.expiresAt ? Date.parse(proposal.expiresAt) <= Date.now() : false;
            const mineAccepted = detail.myRole === "BUYER" ? proposal.buyerAccepted : proposal.sellerAccepted;
            return <article key={proposal.publicId} className={"viewing-proposal " + (mineAccepted ? "is-accepted" : "")}>
              <div className="viewing-section-title"><span className="viewing-proposal-number">Phương án {index + 1}</span><span className="viewing-source">{proposal.manual ? "Hai bên tự đề xuất" : proposal.aiUsed ? "AI gợi ý" : "Theo lịch rảnh chung"}</span></div>
              <h3><CalendarDays size={21} />{viewingWindow(proposal.startsAt, proposal.endsAt)}</h3>
               <p className="viewing-proposal-place"><MapPin size={18} /><span><strong>{proposal.locationLabel}</strong>{proposal.address}</span></p>
               <ViewingMap address={proposal.address} label={proposal.locationLabel} latitude={proposal.latitude} longitude={proposal.longitude} />
              <p className="viewing-explanation">{proposal.explanation}</p>
              {proposal.expiresAt && <p className="viewing-deadline"><Clock3 size={15} />Phản hồi trước {new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" }).format(new Date(proposal.expiresAt))} · Phiên bản {proposal.version || proposal.round}</p>}
              <div className="viewing-consent"><span className={proposal.buyerAccepted ? "has-consent" : ""}><Check size={15} />Người mua: {proposal.buyerAccepted ? "Đã đồng ý" : "Chưa xác nhận"}</span><span className={proposal.sellerAccepted ? "has-consent" : ""}><Check size={15} />Người bán: {proposal.sellerAccepted ? "Đã đồng ý" : "Chưa xác nhận"}</span></div>
              <div className="viewing-actions"><button type="button" className="viewing-primary" disabled={!!busy || mineAccepted || expired}
                onClick={() => void run(proposal.publicId, () => viewingAPI.respond(proposal.publicId, { decision: "ACCEPT" }))}><Check size={17} />{expired ? "Đề xuất đã hết hạn" : mineAccepted ? "Bạn đã đồng ý · Chờ đối phương" : "Đồng ý lịch này"}</button>
                <button type="button" className="viewing-secondary" disabled={!!busy} onClick={() => { setRejectId(proposal.publicId); setReason("TIME"); setRejectionNote(""); }}>Chưa phù hợp</button></div>
              {rejectId === proposal.publicId && <form className="viewing-inline-form" onSubmit={event => { event.preventDefault(); void run("reject", () => viewingAPI.respond(proposal.publicId, { decision: "REJECT", reason, note: rejectionNote })); }}>
                <fieldset className="viewing-rejection-choices"><legend>Tại sao bạn chưa đồng ý?</legend>{(["TIME", "LOCATION", "BOTH", "STOP"] as RejectionReason[]).map(value => <label key={value}><input type="radio" name={"reason-" + proposal.publicId} value={value} checked={reason === value} onChange={() => setReason(value)} />{rejectionLabels[value]}</label>)}</fieldset>
                <label>Lời nhắn cho đối phương<textarea value={rejectionNote} onChange={event => setRejectionNote(event.target.value)} maxLength={1000} required={reason === "OTHER"} rows={2} placeholder="Ghi rõ điều cần thay đổi để hai bên dễ thống nhất." /></label>
                <p>{reason === "STOP" ? "Yêu cầu xem xe sẽ được hủy." : "Phương án cũ được bỏ. Mọi lịch mới cần cả hai xác nhận lại."}</p>
                <div className="viewing-actions"><button type="submit" className="viewing-primary" disabled={!!busy}>{busy === "reject" ? "Đang tìm phương án thay thế..." : "Đề xuất phương án xử lý"}</button><button type="button" className="viewing-text" onClick={() => setRejectId("")}>Đóng</button></div>
              </form>}
            </article>;
          })}</section>}

          {isOpen && <section className="viewing-card"><details><summary className="viewing-editor-title">Tự đề xuất lịch đã trao đổi với đối phương</summary>
            <p className="viewing-muted">Bạn có thể tự đề xuất bất cứ lúc nào, kể cả khi AI không phản hồi. Lịch vẫn phải nằm trong thời gian rảnh, dùng địa điểm cùng chấp nhận và được cả hai xác nhận.</p>
            <ManualForm key={detail.publicId + ":" + detail.revision} detail={detail} busy={!!busy} onSubmit={(startsAt, locationId) => run("manual", () => viewingAPI.manual(detail.publicId, startsAt, locationId))} />
          </details></section>}

          {old.length > 0 && <section className="viewing-card"><details><summary className="viewing-editor-title">Lịch sử đề xuất ({old.length})</summary><div className="viewing-history">{old.map(proposal => <div key={proposal.publicId}><strong>{viewingWindow(proposal.startsAt, proposal.endsAt)}</strong><p>{proposal.locationLabel}</p>
            <span>{proposal.status === "REJECTED" ? "Đã từ chối" : "Đã thay thế"}{proposal.rejectionReason ? " · " + rejectionLabels[proposal.rejectionReason as RejectionReason] : ""}</span>{proposal.rejectionNote && <p>{proposal.rejectionNote}</p>}</div>)}</div></details></section>}
        </>
        : listing ? Number(user?.id) === listing.sellerId ? <section className="viewing-empty"><CalendarDays size={38} /><h2>Đây là tin do bạn đăng</h2><p>Các yêu cầu của người mua sẽ xuất hiện trong danh sách lịch của bạn.</p></section>
        : <section className="viewing-card viewing-create"><span className="viewing-eyebrow">YÊU CẦU XEM XE MỚI</span><div className="viewing-vehicle-summary">{(listing.imageUrl || listing.images[0]) && <img src={listing.imageUrl || listing.images[0]} alt={listing.title} />}<div><h2>{listing.title}</h2><strong>{new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(listing.price)}</strong><p>Người bán: {listing.sellerName}</p></div></div><p className="viewing-muted">Gửi giờ rảnh và điểm gặp cho {listing.sellerName}. Người bán sẽ nhập lịch của họ để cùng tìm giờ phù hợp.</p>
          <div className="viewing-form-row"><label>Thời lượng xem xe<select value={duration} onChange={event => setDuration(Number(event.target.value))}>{[30, 60, 90, 120].map(value => <option key={value} value={value}>{value} phút</option>)}</select></label>
            </div>
          {listing.status === "PUBLISHED" || (listing.status === "RESERVED" && exchangeId) ? <AvailabilityForm duration={duration} busy={!!busy} submitLabel="Gửi yêu cầu xem xe" extra={<label className="viewing-create-note">3. Ghi chú cho người bán<textarea value={createNote} onChange={event => setCreateNote(event.target.value)} maxLength={1000} rows={3} placeholder="Ví dụ: Tôi muốn kiểm tra tình trạng xe, đi thử và xem giấy tờ." /></label>} onSubmit={availability => run("create", () => viewingAPI.create({ listingId: listing.publicId, durationMinutes: duration, availability, note: createNote }))} />
          : <p className="viewing-alert">Tin này không còn nhận lịch xem xe.</p>}</section>
        : <section className="viewing-empty"><CalendarDays size={44} /><h2>Chọn một yêu cầu để theo dõi lịch</h2><p>Bạn có thể gửi yêu cầu xem xe từ bất kỳ tin đăng đang bán nào, sau đó cùng người bán thống nhất lịch.</p><Link to="/products" className="viewing-primary">Tìm xe để đặt lịch</Link></section>}
        {busy && <p role="status" className="viewing-busy"><LoaderCircle size={18} className="viewing-spinner" />{busy === "suggest" || busy === "reject" || busy === "availability" || busy === "time-adjustment" ? "Đang đối chiếu lịch và phân tích phương án; bạn vui lòng chờ..." : "Đang lưu thay đổi..."}</p>}
      </div>
    </div>}
  </div></div>;
}

function AvailabilityForm({ detail, myId, duration, busy, onSubmit, submitLabel, extra }: {
  detail?: ViewingDetail; myId?: number; extra?: ReactNode; duration: number; busy: boolean; submitLabel: string; onSubmit: (input: AvailabilityInput) => Promise<void>;
}) {
  const mine = detail?.availability.filter(slot => slot.userId === myId) || [];
  const [slots, setSlots] = useState<LocalSlot[]>(mine.length ? mine.map(slot => ({ startsAt: viewingInputDate(slot.startsAt), endsAt: viewingInputDate(slot.endsAt), preferred: slot.preferred })) : [initialSlot()]);
  const [locations, setLocations] = useState<{ label: string; address: string }[]>(detail ? [] : [{ label: "", address: "" }]);
  const [accepted, setAccepted] = useState<number[]>(detail?.locations.filter(location => detail.myRole === "BUYER" ? location.buyerAccepted : location.sellerAccepted).map(location => location.id) || []);
  const otherSlots = detail?.availability.filter(slot => slot.userId !== myId && Date.parse(slot.endsAt) > Date.now()) || [];
  const [share, setShare] = useState(false);
  const [error, setError] = useState("");
  const changeStart = (index: number, startsAt: string) => setSlots(current => current.map((slot, i) => {
    if (i !== index) return slot;
    const min = slotEndMin(startsAt, duration);
    const endsAt = min && slot.endsAt >= min ? slot.endsAt : min || "";
    return { ...slot, startsAt, endsAt };
  }));
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError("");
    try {
      for (const slot of slots) {
        const min = slotEndMin(slot.startsAt, duration);
        if (!min || !slot.endsAt || slot.endsAt < min)
          throw new Error("Giờ kết thúc không được trước giờ bắt đầu và khung rảnh phải dài ít nhất " + duration + " phút.");
        if (Date.parse(slot.startsAt + "+07:00") <= Date.now())
          throw new Error("Giờ bắt đầu phải ở tương lai.");
        if (Date.parse(slot.endsAt + "+07:00") > Date.now() + 60 * 86400000)
          throw new Error("Khung rảnh cần nằm trong 60 ngày tới.");
      }
      if (!share) throw new Error("Cần đồng ý chia sẻ các điểm gặp đã nhập với đối phương.");
      if (!accepted.length && !locations.length) throw new Error("Chọn ít nhất một điểm gặp hoặc nhập điểm mới.");
      const values = slots.map(slot => ({ startsAt: viewingIsoDate(slot.startsAt), endsAt: viewingIsoDate(slot.endsAt), preferred: slot.preferred }));
      await onSubmit({ slots: values, locations, acceptedLocationIds: accepted, shareLocations: share });
    } catch (err) { setError(message(err)); }
  };
  return <form className="viewing-availability-form" onSubmit={event => void submit(event)}>
    <div className="viewing-section-title"><h3>1. Chọn thời gian bạn rảnh</h3><span>Giờ Việt Nam (UTC+7)</span></div>
    <p className="viewing-muted">Chọn giờ bắt đầu và kết thúc theo giờ Việt Nam trong 60 ngày tới. Giờ kết thúc có thể ở ngày sau nhưng phải muộn hơn giờ bắt đầu ít nhất {duration} phút. Có thể thêm nhiều khung giờ để dễ thống nhất.</p>
    {otherSlots.length > 0 && <div className="viewing-counterpart-slots"><strong>Giờ đối phương đã chọn</strong><p>Chọn khung phù hợp để thêm vào lịch rảnh của bạn, hoặc nhập giờ khác bên dưới.</p>{otherSlots.map(slot => {
      const start=viewingInputDate(slot.startsAt), end=viewingInputDate(slot.endsAt);
      const selected=slots.some(item => item.startsAt === start && item.endsAt === end);
      return <button type="button" key={slot.startsAt + slot.endsAt} aria-pressed={selected} disabled={busy || Date.parse(slot.startsAt) <= Date.now()} onClick={() => setSlots(current => selected ? current.length > 1 ? current.filter(item => item.startsAt !== start || item.endsAt !== end) : current : current.length < 12 ? [...current.filter(item => item.startsAt !== initialSlot().startsAt || item.endsAt !== initialSlot().endsAt), { startsAt: start, endsAt: end, preferred: slot.preferred }] : current)}><Check size={15} />{viewingWindow(slot.startsAt, slot.endsAt)}{selected ? " · Đã chọn" : " · Tôi rảnh giờ này"}</button>;
    })}</div>}
    <div className="viewing-slot-list">{slots.map((slot, index) => <div key={index} className="viewing-slot-editor">
      <label>Từ ngày, giờ<input aria-label={"Bắt đầu khung " + (index + 1)} type="datetime-local" required min={viewingInputDate(new Date().toISOString())} max={viewingInputDate(new Date(Date.now() + 60 * 86400000 - duration * 60000).toISOString())} value={slot.startsAt} onChange={event => changeStart(index, event.target.value)} disabled={busy} /></label>
      <label>Đến ngày, giờ<input aria-label={"Kết thúc khung " + (index + 1)} type="datetime-local" required min={slotEndMin(slot.startsAt, duration)} max={viewingInputDate(new Date(Date.now() + 60 * 86400000).toISOString())} value={slot.endsAt} onChange={event => setSlots(current => current.map((item, i) => i === index ? { ...item, endsAt: event.target.value } : item))} disabled={busy || !slotEndMin(slot.startsAt, duration)} /></label>
      <label className="viewing-checkbox"><input type="checkbox" checked={slot.preferred} onChange={event => setSlots(current => current.map((item, i) => i === index ? { ...item, preferred: event.target.checked } : item))} />Ưu tiên</label>
      <button type="button" className="viewing-icon" aria-label={"Bỏ khung " + (index + 1)} disabled={slots.length === 1 || busy} onClick={() => setSlots(current => current.filter((_, i) => i !== index))}><X size={17} /></button>
    </div>)}</div>
    <button type="button" className="viewing-text" disabled={busy || slots.length >= 12} onClick={() => setSlots(current => [...current, initialSlot()])}><Plus size={16} />Thêm khung giờ rảnh</button>
    <h3 className="viewing-form-subtitle">2. Địa điểm mong muốn</h3>
     <p className="viewing-muted">Nhập địa chỉ công cộng rõ ràng rồi xem trên bản đồ để kiểm tra. Khi hai bên đã gửi địa điểm, hệ thống sẽ tự gợi ý điểm gặp ở giữa và gần mỗi bên; cả hai vẫn phải xác nhận trước khi chốt lịch.</p>
     {detail?.locations.map(location => <div key={location.id} className="viewing-location-option"><label className="viewing-location-choice">
      <input type="checkbox" checked={accepted.includes(location.id)} onChange={event => setAccepted(current => event.target.checked ? [...current, location.id] : current.filter(id => id !== location.id))} disabled={busy} />
      <span><strong>{location.label}</strong><small>{location.address}</small><b>{location.buyerAccepted && location.sellerAccepted ? "Cả hai đã chấp nhận" : location.ownerId === myId ? "Bạn đề xuất" : "Đối phương đề xuất · Chọn nếu bạn đồng ý"}</b></span>
     </label><ViewingMap address={location.address} label={location.label} latitude={location.latitude} longitude={location.longitude} /></div>)}
    {locations.map((location, index) => <div className="viewing-location-editor" key={index}><label>Tên điểm gặp<input aria-label={"Tên điểm gặp " + (index + 1)} value={location.label} maxLength={100} required onChange={event => setLocations(current => current.map((item, i) => i === index ? { ...item, label: event.target.value } : item))} placeholder="Ví dụ: Quán cà phê trước siêu thị" disabled={busy} /></label>
      <label>Địa chỉ điểm gặp<input aria-label={"Địa chỉ điểm gặp " + (index + 1)} value={location.address} maxLength={300} required onChange={event => setLocations(current => current.map((item, i) => i === index ? { ...item, address: event.target.value } : item))} placeholder="Nhập địa chỉ công cộng hai bên có thể gặp" disabled={busy} /></label>
       <button type="button" className="viewing-icon" aria-label={"Bỏ địa điểm " + (index + 1)} onClick={() => setLocations(current => current.filter((_, i) => i !== index))} disabled={busy}><X size={17} /></button>
       <ViewingMap address={location.address} label={location.label} /></div>)}
    <button type="button" className="viewing-text" disabled={busy || locations.length >= 8} onClick={() => setLocations(current => [...current, { label: "", address: "" }])}><Plus size={16} />Thêm địa điểm khác</button>
    {extra}
    <label className="viewing-sharing"><input type="checkbox" checked={share} onChange={event => setShare(event.target.checked)} required disabled={busy} /><span>Tôi đồng ý chia sẻ các điểm gặp trên với đối phương và cho phép gửi địa chỉ công cộng đã chọn đến OpenStreetMap để gợi ý nơi gặp. Website không tự lấy địa chỉ nhà hoặc vị trí của tôi.</span></label>
    {error && <p role="alert" className="viewing-alert">{error}</p>}
    <button type="submit" className="viewing-primary" disabled={busy}><CalendarDays size={18} />{busy ? "Đang lưu..." : submitLabel}</button>
  </form>;
}
function ManualForm({ detail, busy, onSubmit }: { detail: ViewingDetail; busy: boolean; onSubmit: (startsAt: string, locationId: number) => Promise<void> }) {
  const places = detail.locations.filter(location => location.buyerAccepted && location.sellerAccepted);
  const [time, setTime] = useState("");
  const [place, setPlace] = useState(places[0]?.id || 0);
  return <form className="viewing-manual-form" onSubmit={event => { event.preventDefault(); if (time && place) void onSubmit(viewingIsoDate(time), place); }}>
    <div className="viewing-form-row"><label>Ngày, giờ hai bên muốn gặp<input type="datetime-local" value={time} onChange={event => setTime(event.target.value)} required disabled={busy} /></label>
      <label>Địa điểm cùng chấp nhận<select value={place} onChange={event => setPlace(Number(event.target.value))} required disabled={busy}><option value={0} disabled>Chọn địa điểm</option>{places.map(location => <option key={location.id} value={location.id}>{location.label} · {location.address}</option>)}</select></label></div>
     <ViewingMap address={places.find(location => location.id === place)?.address || ""} label={places.find(location => location.id === place)?.label} latitude={places.find(location => location.id === place)?.latitude} longitude={places.find(location => location.id === place)?.longitude} />
     <button type="submit" className="viewing-secondary" disabled={busy || !places.length}>Gửi phương án để cả hai xác nhận</button>
  </form>;
}
