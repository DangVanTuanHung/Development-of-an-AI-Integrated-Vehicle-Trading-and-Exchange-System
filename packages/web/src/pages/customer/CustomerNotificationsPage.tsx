import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createNotificationHistory } from "../../../../shared-code/src/utils/notificationHistory";
import { internalNotificationTarget } from "../../../../shared-code/src/utils/notificationTargets";
import { useAuth } from "@ebike/shared-code/hooks";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeftRight, ArrowRight, CalendarDays, CheckCheck, RefreshCw } from "lucide-react";
import { notificationAPI } from "@ebike/shared-code/api";
import type { UserNotification } from "@ebike/shared-code/types";
import "../../styles/vehicle-viewings.css";

const CustomerNotificationsPage = () => {
  const { user } = useAuth();
  return <NotificationInbox key={String(user?.id ?? "guest")} />;
};

function NotificationInbox() {
  const navigate = useNavigate();
  const history = useMemo(() => createNotificationHistory(notificationAPI.history), []);
  const inbox = { ...useSyncExternalStore(history.subscribe, history.snapshot), ...history };
  useEffect(() => { void history.refresh(); return history.cancel; }, [history]);
  const opening = useRef(new Set<number>());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { refreshLatest } = inbox;

  useEffect(() => {
    const refresh = () => { if (!document.hidden) refreshLatest(); };
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [refreshLatest]);

  const open = async (notification: UserNotification) => {
    if (opening.current.has(notification.id)) return;
    opening.current.add(notification.id);
    try {
      if (!notification.read) {
        try {
          inbox.markRead(await notificationAPI.markAsRead(notification.id));
          window.dispatchEvent(new Event("viewing-notifications-updated"));
        } catch { setError("Chưa cập nhật được trạng thái đã đọc."); }
      }
      const destination = internalNotificationTarget(notification.targetUrl);
      if (destination) navigate(destination);
    } finally {
      opening.current.delete(notification.id);
    }
  };
  const markAll = async () => {
    setBusy(true); setError("");
    try {
      await notificationAPI.markAllAsRead();
      inbox.refresh();
      window.dispatchEvent(new Event("viewing-notifications-updated"));
    } catch { setError("Chưa thể đánh dấu thông báo đã đọc."); }
    finally { setBusy(false); }
  };
  const { loading, unreadCount: unread, items: notifications } = inbox;
  return <div className="viewing-page"><div className="viewing-shell max-w-5xl">
    <header className="viewing-heading"><div><span className="viewing-eyebrow"><CalendarDays size={16} />MOTIONX · THÔNG BÁO</span>
      <h1>Thông báo của bạn</h1><p>Yêu cầu mới, phản hồi, lịch xem xe và tiến độ trao đổi của bạn.</p></div>
      <div className="viewing-actions"><Link to="/viewings" className="viewing-secondary"><CalendarDays size={17} />Lịch xem xe</Link><Link to="/exchanges" className="viewing-secondary"><ArrowLeftRight size={17} />Trao đổi xe</Link></div></header>
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-slate-500">{unread ? unread + " thông báo chưa đọc" : "Bạn đã xem hết thông báo"}</p>
      <div className="viewing-actions"><button type="button" className="viewing-secondary" onClick={() => { setError(""); inbox.refresh(); }} disabled={loading}><RefreshCw size={16} />Làm mới</button>
        <select aria-label="Lọc thông báo" className="rounded-lg border border-violet-100 bg-white p-2 text-sm" value={inbox.unreadOnly ? "unread" : "all"}
          onChange={event => inbox.chooseUnread(event.target.value === "unread")}><option value="all">Tất cả</option><option value="unread">Chưa đọc</option></select>
        <button type="button" className="viewing-secondary" onClick={() => void markAll()} disabled={busy || !unread}><CheckCheck size={17} />Đánh dấu đã đọc</button></div></div>
    {(error || inbox.error) && <p role="alert" className="viewing-alert mb-5">{error || inbox.error}</p>}
    {loading ? <div className="viewing-empty" role="status">Đang tải thông báo...</div>
      : !notifications.length ? <section className="viewing-empty"><CalendarDays size={40} /><h2>{inbox.unreadOnly ? "Không có thông báo chưa đọc" : "Chưa có thông báo"}</h2><p>Khi có yêu cầu mới hoặc phản hồi, thông báo sẽ xuất hiện tại đây.</p><Link to="/exchanges" className="viewing-primary">Xem đề nghị trao đổi</Link></section>
      : <div className="space-y-3">{notifications.map(notification => <button key={notification.id} type="button" onClick={() => void open(notification)}
        className={"w-full rounded-2xl border p-5 text-left transition hover:border-violet-400 hover:shadow-sm " + (notification.read ? "border-slate-200 bg-white" : "border-violet-300 bg-violet-50")}>
        <div className="flex items-start gap-4"><span className="mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-violet-100 text-violet-700">{notification.type === "EXCHANGE" ? <ArrowLeftRight size={20} /> : <CalendarDays size={20} />}</span>
          <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><span className="text-xs font-bold text-violet-600">{notification.type === "EXCHANGE" ? "Trao đổi xe" : notification.type === "APPOINTMENT" ? "Lịch xem xe" : "Thông báo"}</span>{!notification.read && <span className="rounded-full bg-violet-600 px-2 py-0.5 text-[10px] font-bold text-white">Mới</span>}</div>
            <h2 className="mt-2 text-base font-extrabold text-slate-900">{notification.title}</h2><p className="mt-2 text-sm leading-6 text-slate-600">{notification.message}</p>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><time className="text-xs text-slate-400">{new Date(notification.createdAt).toLocaleString("vi-VN")}</time>
              <span className="inline-flex items-center gap-1.5 text-sm font-bold text-violet-700">{notification.type === "EXCHANGE" ? "Xem trao đổi" : notification.type === "APPOINTMENT" ? "Xem lịch hẹn" : "Xem chi tiết"}<ArrowRight size={15} /></span></div></div>
        </div></button>)}</div>}
    {inbox.nextBeforeId != null && !loading && <button type="button" className="viewing-secondary mt-5" disabled={inbox.loadingMore}
      onClick={() => void inbox.loadMore()}>{inbox.loadingMore ? "Đang tải..." : "Xem thêm thông báo"}</button>}
  </div></div>;
};
export default CustomerNotificationsPage;
