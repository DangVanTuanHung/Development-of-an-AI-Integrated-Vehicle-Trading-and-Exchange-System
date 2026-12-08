import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { Clock3, Headphones, Mail, Search, Send, ShieldCheck, TicketCheck } from "lucide-react";
import { supportAPI } from "@ebike/shared-code/api";
import type { SupportTicket } from "@ebike/shared-code/types";
import { useAuth } from "@ebike/shared-code/hooks";
import VehicleThumbnail from "../components/VehicleThumbnail";

const faqs = [
  ["Đặt hàng", "Chọn xe, thêm vào giỏ và kiểm tra thông tin tại bước thanh toán."],
  ["Thanh toán an toàn", "MOTIONX không bao giờ yêu cầu mật khẩu, OTP hoặc CVV qua chat."],
  ["Giao hàng", "Theo dõi trạng thái đơn trong tài khoản; nếu chậm giao, gửi mã đơn để được kiểm tra."],
  ["Đổi hoặc hủy đơn", "Mở chi tiết đơn để gửi yêu cầu hủy, hoặc tạo ticket nếu đơn đã vận chuyển."],
  ["Bảo hành kỹ thuật", "Gửi mã đơn, số khung và mô tả hiện tượng để nhân viên kiểm tra."]
];
const labels: Record<string, string> = { OPEN: "Đã tiếp nhận", IN_PROGRESS: "Đang xử lý", WAITING_CUSTOMER: "Cần bổ sung", RESOLVED: "Đã giải quyết", CLOSED: "Đã đóng" };
const field = "w-full rounded-xl border px-4 py-3";

export default function SupportPagePremium() {
  const { isAuthenticated, user } = useAuth();
  return <SupportPage key={isAuthenticated ? String(user?.id ?? "signed-in") : "public"} />;
}

function SupportPage() {
  const { isAuthenticated, user } = useAuth();
  const [query, setQuery] = useState("");
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [search] = useSearchParams();
  const location = useLocation();
  const selected = search.get("ticket");
  const selectedCard = useRef<HTMLDivElement>(null);
  const [listLoading, setListLoading] = useState(false);
  const [reload, setReload] = useState(0);
  const [sent, setSent] = useState<SupportTicket | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reply, setReply] = useState<Record<number, string>>({});
  const [form, setForm] = useState({
    requesterName: user?.fullName ?? "", requesterEmail: user?.email ?? "",
    category: "ORDER", subject: "", message: "", listingPublicId: ""
  });

  useEffect(() => {
    if (user) setForm(current => ({ ...current, requesterName: current.requesterName || user.fullName || "", requesterEmail: current.requesterEmail || user.email || "" }));
  }, [user]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const controller = new AbortController();
    setListLoading(true);
    void supportAPI.mine(controller.signal).then(items => {
      if (!controller.signal.aborted) setTickets(items);
    }).catch(() => {
      if (!controller.signal.aborted) setError("Không thể tải danh sách yêu cầu.");
    }).finally(() => {
      if (!controller.signal.aborted) setListLoading(false);
    });
    return () => controller.abort();
  }, [isAuthenticated, reload]);

  useEffect(() => {
    if (!listLoading && selectedCard.current) {
      selectedCard.current.focus({ preventScroll: true });
      selectedCard.current.scrollIntoView({ block: "center" });
    }
  }, [selected, listLoading]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (!form.requesterName.trim() || !form.requesterEmail.trim() || !form.subject.trim() || form.message.trim().length < 10) {
      setError("Vui lòng nhập đủ thông tin; nội dung cần ít nhất 10 ký tự."); return;
    }
    try {
      setBusy(true);
      const ticket = await supportAPI.create(form);
      setSent(ticket);
      if (isAuthenticated) setTickets(current => [ticket, ...current]);
      setForm(current => ({ ...current, subject: "", message: "", listingPublicId: "" }));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Không thể gửi yêu cầu.");
    } finally { setBusy(false); }
  };

  const addInformation = async (ticket: SupportTicket) => {
    const message = reply[ticket.id]?.trim() ?? "";
    if (message.length < 10) { setError("Thông tin bổ sung cần ít nhất 10 ký tự."); return; }
    try {
      setBusy(true); setError("");
      const updated = await supportAPI.reply(ticket.id, message);
      setTickets(current => current.map(item => item.id === updated.id ? updated : item));
      setReply(current => ({ ...current, [ticket.id]: "" }));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Không thể gửi thông tin bổ sung.");
    } finally { setBusy(false); }
  };

  return <div className="min-h-screen bg-[#f8f7fc] px-5 pb-20 pt-28"><section className="mx-auto max-w-7xl">
    <header className="rounded-[32px] bg-gradient-to-br from-[#24163d] via-[#3b1c74] to-[#7136db] p-8 text-white shadow-2xl md:p-12">
      <div className="grid gap-8 lg:grid-cols-[1.4fr_.8fr]"><div>
        <p className="text-xs font-bold uppercase tracking-[.28em] text-violet-200">MotionX Care</p>
        <h1 className="mt-4 text-4xl font-black md:text-5xl">Bạn cần hỗ trợ điều gì?</h1>
        <p className="mt-4 text-violet-100">Gửi yêu cầu có mã theo dõi; nhân sự sẽ kiểm tra, ghi kết quả và cập nhật trạng thái cho bạn.</p>
        <div className="mt-7 flex items-center rounded-2xl bg-white px-5 text-slate-900"><Search className="text-violet-600"/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Tìm thanh toán, giao hàng, bảo hành..." className="w-full px-4 py-4 outline-none"/></div>
      </div><div className="grid gap-3">
        <a href="tel:19001234" className="rounded-2xl bg-white/10 p-5"><Headphones/><b className="mt-3 block">1900 1234</b><small>08:00 – 20:00 mỗi ngày</small></a>
        <a href="mailto:support@motionx.vn" className="rounded-2xl bg-white/10 p-5"><Mail/><b className="mt-3 block">support@motionx.vn</b><small>Gửi mã ticket khi liên hệ</small></a>
      </div></div>
    </header>
    <div className="mt-8 grid gap-8 lg:grid-cols-2">
      <article className="rounded-[28px] bg-white p-7 shadow-sm"><div className="flex justify-between"><h2 className="text-2xl font-bold">Câu hỏi thường gặp</h2><ShieldCheck className="text-violet-600"/></div><div className="mt-6 space-y-3">{faqs.filter(item => item.join(" ").toLocaleLowerCase("vi").includes(query.toLocaleLowerCase("vi"))).map(item => <details key={item[0]} className="rounded-2xl border p-5"><summary className="cursor-pointer font-bold">{item[0]}</summary><p className="mt-3 text-sm leading-6 text-slate-600">{item[1]}</p></details>)}</div></article>
      <article className="rounded-[28px] bg-white p-7 shadow-sm">
        <h2 className="text-2xl font-bold">Gửi yêu cầu hỗ trợ</h2><p className="mt-1 text-sm text-slate-500">Bạn sẽ nhận mã ticket để theo dõi.</p>
        {sent && <div role="status" className="mt-4 rounded-xl bg-emerald-50 p-4 text-emerald-800"><TicketCheck className="inline"/> <b>Đã gửi · {sent.ticketCode}</b>
          {isAuthenticated && <Link className="ml-3 font-semibold underline" to={"/support?ticket=" + sent.id}>Xem yêu cầu</Link>}
        </div>}
        {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <form onSubmit={submit} className="mt-5 space-y-4"><div className="grid gap-4 sm:grid-cols-2">
          <input required value={form.requesterName} onChange={event => setForm({ ...form, requesterName: event.target.value })} placeholder="Họ tên *" className={field}/>
          <input required type="email" value={form.requesterEmail} onChange={event => setForm({ ...form, requesterEmail: event.target.value })} placeholder="Email *" className={field}/>
        </div>
        <select value={form.category} onChange={event => setForm({ ...form, category: event.target.value })} className={field}><option value="ORDER">Đơn hàng</option><option value="PAYMENT">Thanh toán</option><option value="DELIVERY">Giao hàng</option><option value="WARRANTY">Bảo hành / kỹ thuật</option><option value="ACCOUNT">Tài khoản</option><option value="MARKETPLACE">Mua bán xe</option><option value="GENERAL">Khác</option></select>
        {form.category === "MARKETPLACE" && <label className="block text-sm font-semibold text-slate-700">Mã tin xe liên quan (nếu có)<input value={form.listingPublicId} onChange={event => setForm({ ...form, listingPublicId: event.target.value })} placeholder="Mã cuối đường dẫn /listing/..." className={field + " mt-2"}/></label>}
        <input required value={form.subject} onChange={event => setForm({ ...form, subject: event.target.value })} placeholder="Chủ đề *" className={field}/>
        <textarea required minLength={10} rows={6} value={form.message} onChange={event => setForm({ ...form, message: event.target.value })} placeholder="Mô tả chi tiết và mã đơn liên quan... *" className={field}/>
        <button disabled={busy} className="flex w-full justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-700 to-fuchsia-500 py-3.5 font-bold text-white disabled:opacity-50"><Send size={18}/>{busy ? "Đang gửi..." : "Gửi yêu cầu"}</button></form>
      </article>
    </div>
    {selected && !isAuthenticated && <Link className="mt-6 inline-block font-semibold text-violet-700" to="/auth"
      state={{ from: location.pathname + location.search }}>Đăng nhập để xem yêu cầu hỗ trợ</Link>}
    {isAuthenticated && <article className="mt-8 rounded-[28px] bg-white p-7 shadow-sm"><div className="flex items-center justify-between"><h2 className="flex items-center gap-2 text-xl font-bold"><Clock3 className="text-violet-600"/>Yêu cầu của tôi</h2><button type="button" disabled={listLoading} onClick={() => setReload(value => value + 1)} className="text-sm font-semibold text-violet-700">Làm mới</button></div>
      {selected && !listLoading && !error && !tickets.some(ticket => String(ticket.id) === selected) &&
        <p className="mt-3 text-sm text-slate-600" role="status">Không tìm thấy yêu cầu trong tài khoản này.</p>}
      <div className="mt-5 grid gap-3 md:grid-cols-2">{listLoading ? <p role="status">Đang tải yêu cầu...</p>
        : tickets.length ? tickets.map(ticket => <div key={ticket.id} ref={String(ticket.id) === selected ? selectedCard : undefined}
          tabIndex={String(ticket.id) === selected ? -1 : undefined} className={`rounded-2xl border p-5 ${String(ticket.id) === selected ? "border-violet-600" : ""}`}><div className="flex justify-between gap-2"><b className="text-violet-700">{ticket.ticketCode}</b><span className="rounded-full bg-violet-50 px-3 py-1 text-xs font-bold text-violet-700">{labels[ticket.status]}</span></div>
        <h3 className="mt-3 font-bold">{ticket.subject}</h3><p className="mt-2 whitespace-pre-wrap text-sm text-slate-500">{ticket.message}</p>
        {ticket.listingPublicId && (ticket.listingStatus === "PUBLISHED" ? <a href={`/listing/${ticket.listingPublicId}`} className="mt-3 flex items-center gap-3 rounded-xl border p-2 text-sm font-semibold text-violet-700"><VehicleThumbnail url={ticket.listingImageUrl} alt={ticket.listingTitle ?? "Xe liên quan"} className="h-16 w-24" />{ticket.listingTitle ?? "Xem xe liên quan"}</a> : <div className="mt-3 flex items-center gap-3 rounded-xl border p-2 text-sm text-slate-600"><VehicleThumbnail url={ticket.listingImageUrl} alt={ticket.listingTitle ?? "Xe liên quan"} className="h-16 w-24" />{ticket.listingTitle ?? "Xe liên quan"} · Tin chưa hiển thị công khai</div>)}
        {ticket.customerReply && <p className="mt-3 rounded-xl bg-blue-50 p-3 text-sm"><b>Thông tin từ nhân viên:</b> {ticket.customerReply}</p>}
        {ticket.resolutionNote && <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm"><b>Kết quả xử lý:</b> {ticket.resolutionNote}</p>}
        {ticket.history?.length ? <details className="mt-3 text-sm" open={String(ticket.id) === selected}><summary className="cursor-pointer font-semibold text-violet-700">Lịch sử cập nhật</summary><div className="mt-2 space-y-2">{ticket.history.map((entry, index) => <p key={index} className="rounded-lg bg-slate-50 p-2"><b>{labels[entry.toStatus]}</b> · {new Date(entry.createdAt).toLocaleString("vi-VN")}{entry.note && <span className="block whitespace-pre-wrap">{entry.note}</span>}</p>)}</div></details> : null}
        {ticket.status === "WAITING_CUSTOMER" && <div className="mt-4"><label className="text-sm font-semibold">Bổ sung thông tin<textarea value={reply[ticket.id] ?? ""} onChange={event => setReply(current => ({ ...current, [ticket.id]: event.target.value }))} minLength={10} maxLength={5000} rows={3} className={field + " mt-2"}/></label><button type="button" disabled={busy} onClick={() => void addInformation(ticket)} className="mt-2 rounded-lg bg-violet-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Gửi bổ sung</button></div>}
      </div>) : <p className="text-sm text-slate-500">Bạn chưa có yêu cầu nào.</p>}</div>
    </article>}
  </section></div>;
}
