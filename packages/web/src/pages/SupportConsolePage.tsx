import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { CheckCircle2, Clock3, Headphones, RefreshCw, Search, ShieldAlert, UserRoundCheck } from "lucide-react";
import { useLocation } from "react-router-dom";
import { supportAPI } from "@ebike/shared-code/api";
import type { SupportTicket, SupportTicketPriority, SupportTicketStatus } from "@ebike/shared-code/types";
import VehicleThumbnail from "../components/VehicleThumbnail";

const statusNames: Record<SupportTicketStatus, string> = {
  OPEN: "Mới tiếp nhận",
  IN_PROGRESS: "Đang xử lý",
  WAITING_CUSTOMER: "Chờ khách hàng",
  RESOLVED: "Đã giải quyết",
  CLOSED: "Đã đóng"
};
const priorityNames: Record<SupportTicketPriority, string> = {
  LOW: "Thấp",
  NORMAL: "Bình thường",
  HIGH: "Cao",
  URGENT: "Khẩn cấp"
};
const statuses = Object.keys(statusNames) as SupportTicketStatus[];
const priorities = Object.keys(priorityNames) as SupportTicketPriority[];

type Draft = { status: SupportTicketStatus; priority: SupportTicketPriority; staffNote: string; customerReply: string; resolutionNote: string };
const draftFor = (ticket: SupportTicket): Draft => ({
  status: ticket.status,
  priority: ticket.priority,
  staffNote: ticket.staffNote ?? "",
  customerReply: "",
  resolutionNote: ticket.resolutionNote ?? ""
});

export default function SupportConsolePage() {
  const location = useLocation();
  const scope: "admin" | "manager" = location.pathname.startsWith("/manager") ? "manager" : "admin";
  const [items, setItems] = useState<SupportTicket[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState(new URLSearchParams(location.search).get("status") ?? "");
  const notifiedTicket = Number(new URLSearchParams(location.search).get("ticket"));
  const openedNotification = useRef(0);
  const [priorityFilter, setPriorityFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const tickets = await supportAPI.adminList(scope);
      setItems(tickets);
      const requestedId = notifiedTicket;
      const next = tickets.find((ticket) => ticket.id === requestedId && openedNotification.current !== requestedId) ?? tickets.find((ticket) => ticket.id === selectedId) ?? tickets[0] ?? null;
      if (next && next.id === notifiedTicket) openedNotification.current = notifiedTicket;
      setSelectedId(next?.id ?? null);
      setDraft(next ? draftFor(next) : null);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể tải yêu cầu hỗ trợ.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, [scope]);
  useEffect(() => { setFilter(new URLSearchParams(location.search).get("status") ?? ""); }, [location.search]);
  useEffect(() => {
    if (!notifiedTicket) { openedNotification.current = 0; return; }
    if (openedNotification.current === notifiedTicket) return;
    const item = items.find(ticket => ticket.id === notifiedTicket);
    if (item) openedNotification.current = notifiedTicket;
    if (item && selectedId !== item.id) {
      setSelectedId(item.id);
      setDraft(draftFor(item));
      setSearch("");
      setPriorityFilter("");
      setSuccess("");
    }
  }, [notifiedTicket, items]);

  const selected = items.find((item) => item.id === selectedId) ?? null;
  const visible = useMemo(() => items.filter((item) => {
    if (item.id === notifiedTicket && item.id === selectedId) return true;
    if (priorityFilter && item.priority !== priorityFilter) return false;
    if (filter === "active" ? ["RESOLVED", "CLOSED"].includes(item.status) : filter === "done" ? !["RESOLVED", "CLOSED"].includes(item.status) : filter === "URGENT" ? item.priority !== "URGENT" : filter && item.status !== filter) return false;
    const haystack = [item.ticketCode, item.requesterName, item.requesterEmail, item.subject, item.listingTitle].join(" ").toLocaleLowerCase("vi");
    return haystack.includes(search.trim().toLocaleLowerCase("vi"));
  }), [items, filter, search, priorityFilter, notifiedTicket, selectedId]);
  const stats = useMemo(() => ({
    open: items.filter((item) => item.status === "OPEN").length,
    doing: items.filter((item) => item.status === "IN_PROGRESS").length,
    urgent: items.filter((item) => item.priority === "URGENT").length,
    done: items.filter((item) => ["RESOLVED", "CLOSED"].includes(item.status)).length
  }), [items]);

  const select = (ticket: SupportTicket) => {
    setSelectedId(ticket.id);
    setDraft(draftFor(ticket));
    setSuccess("");
    setError("");
  };
  const allowedNext: Record<SupportTicketStatus, SupportTicketStatus[]> = {
    OPEN: ["OPEN", "IN_PROGRESS"],
    IN_PROGRESS: ["IN_PROGRESS", "WAITING_CUSTOMER", "RESOLVED"],
    WAITING_CUSTOMER: ["WAITING_CUSTOMER", "IN_PROGRESS"],
    RESOLVED: ["RESOLVED", "CLOSED", "IN_PROGRESS"],
    CLOSED: ["CLOSED", "IN_PROGRESS"]
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!selected || !draft || saving) return;
    if (draft.status !== selected.status && draft.status === "WAITING_CUSTOMER" && draft.customerReply.trim().length < 10) { setError("Nêu thông tin khách cần bổ sung (ít nhất 10 ký tự)."); return; }
    if (draft.status !== selected.status && ["RESOLVED", "CLOSED"].includes(draft.status) && draft.resolutionNote.trim().length < 10) { setError("Ghi kết quả xử lý cụ thể (ít nhất 10 ký tự)."); return; }
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const updated = await supportAPI.update(scope, selected.id, {
        status: draft.status,
        priority: draft.priority,
        staffNote: draft.staffNote.trim() !== (selected.staffNote ?? "") ? draft.staffNote.trim() : undefined,
        customerReply: draft.customerReply.trim() || undefined,
        resolutionNote: draft.resolutionNote.trim() !== (selected.resolutionNote ?? "") ? draft.resolutionNote.trim() : undefined
      });
      setItems((current) => current.map((ticket) => ticket.id === updated.id ? updated : ticket));
      setDraft(draftFor(updated));
      setSuccess("Đã lưu yêu cầu hỗ trợ.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể cập nhật yêu cầu.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.2em] text-blue-600">Customer care center</p>
          <h1 className="mt-2 text-3xl font-bold">Trung tâm hỗ trợ</h1>
          <p className="mt-1 text-sm text-slate-500">Tiếp nhận và theo dõi yêu cầu khách hàng.</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading || saving}
          className="flex items-center gap-2 rounded-lg border bg-white px-4 py-2 text-sm font-semibold disabled:opacity-50">
          <RefreshCw size={16} /> Làm mới
        </button>
      </div>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {success && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">{success}</p>}
      {notifiedTicket > 0 && !loading && !error && !items.some(ticket => ticket.id === notifiedTicket) &&
        <p role="status" className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">Không tìm thấy yêu cầu hỗ trợ này.</p>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Mới tiếp nhận", stats.open, Headphones, "OPEN"],
          ["Đang xử lý", stats.doing, Clock3, "IN_PROGRESS"],
          ["Khẩn cấp", stats.urgent, ShieldAlert, "URGENT"],
          ["Hoàn tất", stats.done, CheckCircle2, "done"]
        ].map(([label, value, Icon, target]) => {
          const Symbol = Icon as typeof Headphones;
          return <button type="button" key={label as string} onClick={() => setFilter(target as string)} className="rounded-xl border bg-white p-5 text-left shadow-sm transition hover:border-blue-300 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">
            <Symbol className="text-blue-600" size={20} />
            <p className="mt-4 text-xs font-bold uppercase text-slate-400">{label as string}</p>
            <p className="mt-1 text-3xl font-bold">{loading ? "—" : value as number}</p>
          </button>;
        })}
      </div>
      <div className="grid min-h-[620px] overflow-hidden rounded-xl border bg-white shadow-sm lg:grid-cols-[380px_1fr]">
        <aside className="border-r bg-slate-50/60">
          <div className="border-b p-4">
            <div className="flex items-center rounded-lg border bg-white px-3">
              <Search size={17} className="text-slate-400" />
              <input value={search} onChange={(event) => setSearch(event.target.value)}
                placeholder="Mã ticket, tên, email, chủ đề..." aria-label="Tìm yêu cầu hỗ trợ"
                className="w-full px-3 py-2.5 text-sm outline-none" />
            </div>
              <select aria-label="Lọc mức ưu tiên" className="rounded-lg border bg-white px-3 py-2 text-sm" value={priorityFilter} onChange={event => setPriorityFilter(event.target.value)}>
                <option value="">Mọi mức ưu tiên</option>
                {priorities.map(value => <option key={value} value={value}>{priorityNames[value]}</option>)}
              </select>
            <select value={filter} onChange={(event) => setFilter(event.target.value)}
              aria-label="Lọc trạng thái yêu cầu" className="mt-3 w-full rounded-lg border bg-white px-3 py-2 text-sm">
              <option value="">Tất cả trạng thái</option>
              <option value="active">Cần xử lý</option>
              <option value="URGENT">Ưu tiên khẩn cấp</option>
              <option value="done">Hoàn tất</option>
              {statuses.map((status) => <option key={status} value={status}>{statusNames[status]}</option>)}
            </select>
          </div>
          <div className="max-h-[540px] overflow-y-auto p-3">
            {loading ? <p className="p-5 text-sm text-slate-500">Đang tải...</p>
              : visible.length === 0 ? <p className="p-5 text-sm text-slate-500">Không có yêu cầu phù hợp.</p>
                : visible.map((ticket) => <button key={ticket.id} type="button" onClick={() => select(ticket)}
                  className={"mb-2 w-full rounded-lg border p-4 text-left " +
                    (selectedId === ticket.id ? "border-blue-300 bg-blue-50" : "bg-white hover:border-slate-300")}>
                  <div className="flex justify-between gap-2">
                    <b className="text-sm text-blue-700">{ticket.ticketCode}</b>
                    <span className="text-xs text-slate-400">{new Date(ticket.createdAt).toLocaleDateString("vi-VN")}</span>
                  </div>
                  <p className="mt-2 truncate font-semibold">{ticket.subject}</p>
                  {ticket.listingTitle && <p className="mt-1 truncate text-xs text-violet-700">Xe: {ticket.listingTitle}</p>}
                  <p className="mt-1 truncate text-sm text-slate-500">{ticket.requesterName} · {statusNames[ticket.status]}</p>
                </button>)}
          </div>
        </aside>
        <main className="p-4 sm:p-6">
          {!selected || !draft ? <div className="flex h-full items-center justify-center text-slate-400">Chọn một yêu cầu để xử lý</div>
            : <form onSubmit={save} className="mx-auto max-w-3xl">
              <div className="flex flex-wrap justify-between gap-4 border-b pb-5">
                <div>
                  <p className="text-sm font-bold text-blue-700">{selected.ticketCode}</p>
                  <h2 className="mt-1 text-2xl font-bold">{selected.subject}</h2>
                  <p className="mt-2 text-sm text-slate-500">{selected.requesterName} · {selected.requesterEmail}</p>
                </div>
                <span className="h-fit rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">{selected.category}</span>
              </div>
              <div className="my-6 whitespace-pre-wrap rounded-xl bg-slate-50 p-5 text-sm leading-7 text-slate-700">{selected.message}</div>
              {selected.listingPublicId && <a href={`/${scope}/listings?listing=${selected.listingPublicId}`} className="mb-5 flex items-center gap-4 rounded-xl border border-violet-100 p-3 text-sm font-semibold text-violet-700 hover:bg-violet-50"><VehicleThumbnail url={selected.listingImageUrl} alt={selected.listingTitle ?? "Xe liên quan"} className="h-20 w-28" /><span>Xe liên quan: {selected.listingTitle ?? selected.listingPublicId}<br/><small>Mở màn kiểm tra tin xe →</small></span></a>}
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-xs font-bold uppercase text-slate-500">Trạng thái
                  <select disabled={saving} value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value as SupportTicketStatus })}
                    className="mt-2 w-full rounded-lg border px-3 py-2.5 text-sm normal-case text-slate-800">
                    {allowedNext[selected.status].map((status) => <option key={status} value={status}>{statusNames[status]}</option>)}
                  </select>
                </label>
                <label className="text-xs font-bold uppercase text-slate-500">Ưu tiên
                  <select disabled={saving} value={draft.priority} onChange={(event) => setDraft({ ...draft, priority: event.target.value as SupportTicketPriority })}
                    className="mt-2 w-full rounded-lg border px-3 py-2.5 text-sm normal-case text-slate-800">
                    {priorities.map((priority) => <option key={priority} value={priority}>{priorityNames[priority]}</option>)}
                  </select>
                </label>
              </div>
              <label className="mt-5 block text-xs font-bold uppercase text-slate-500">Ghi chú nội bộ (khách hàng không thấy)
                <textarea value={draft.staffNote} onChange={(event) => setDraft({ ...draft, staffNote: event.target.value })}
                  maxLength={5000} rows={6} className="mt-2 w-full rounded-xl border p-4 text-sm normal-case outline-none focus:ring-2 focus:ring-blue-100"
                  placeholder="Ghi nhận bước kiểm tra, chứng cứ và đầu việc đã thực hiện..." />
              </label>
              <label className="mt-5 block text-xs font-bold uppercase text-slate-500">Thông tin gửi khách {draft.status === "WAITING_CUSTOMER" && "(bắt buộc)"}
                <textarea value={draft.customerReply} onChange={(event) => setDraft({ ...draft, customerReply: event.target.value })} maxLength={5000} rows={3} className="mt-2 w-full rounded-xl border p-4 text-sm normal-case" placeholder="Nêu thông tin cần bổ sung hoặc bước tiếp theo; khách sẽ thấy trong yêu cầu của tôi." />
              </label>
              <label className="mt-5 block text-xs font-bold uppercase text-slate-500">Kết quả xử lý {(["RESOLVED", "CLOSED"].includes(draft.status)) && "(bắt buộc)"}
                <textarea value={draft.resolutionNote} onChange={(event) => setDraft({ ...draft, resolutionNote: event.target.value })} maxLength={5000} rows={3} className="mt-2 w-full rounded-xl border p-4 text-sm normal-case" placeholder="Ghi quyết định, việc đã làm và căn cứ; khách sẽ thấy kết quả này." />
              </label>
              {selected.history?.length ? <section className="mt-6 space-y-2 border-t pt-4"><h3 className="font-bold">Lịch sử xử lý</h3>{selected.history.map((entry, index) => <div key={`${entry.createdAt}-${index}`} className="rounded-lg bg-slate-50 p-3 text-sm"><b>{entry.actor}</b> · {statusNames[entry.toStatus]} · {new Date(entry.createdAt).toLocaleString("vi-VN")}{entry.note && <p className="mt-1 whitespace-pre-wrap text-slate-600">{entry.note}</p>}</div>)}</section> : null}
              <button disabled={saving} className="mt-4 flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                <UserRoundCheck size={17} />{saving ? "Đang lưu..." : "Lưu xử lý"}
              </button>
              {selected.assignedTo && <p className="mt-3 text-xs text-slate-400">Phụ trách: {selected.assignedTo}</p>}
            </form>}
        </main>
      </div>
    </div>
  );
}
