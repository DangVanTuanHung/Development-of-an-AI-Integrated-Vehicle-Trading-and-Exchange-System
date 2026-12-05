import { useEffect, useRef, useState } from "react";
import { navigationRefresher } from "../../../../shared-code/src/utils/navigationCounts";
import { useAuth } from "@ebike/shared-code/hooks";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeftRight, ArrowRight, CalendarDays, CheckCheck, RefreshCw } from "lucide-react";
import { notificationAPI } from "@ebike/shared-code/api";
import type { UserNotification } from "@ebike/shared-code/types";
import "../../styles/vehicle-viewings.css";

const CustomerNotificationsPage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const refreshRef = useRef<() => void>(() => {});
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = () => refreshRef.current();
  useEffect(() => {
    let active = true;
    setNotifications([]);
    setLoading(true);
    const sync = navigationRefresher(async () => {
      try { return await notificationAPI.list(); }
      catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Không thể tải thông báo.");
        throw cause;
      }
    }, items => { setNotifications(items); setError(""); });
    const refresh = () => {
      if (!document.hidden) void sync.refresh(true).finally(() => { if (active) setLoading(false); });
    };
    refreshRef.current = refresh;
    refresh();
    const timer = window.setInterval(() => {
      if (!document.hidden) void sync.refresh().finally(() => { if (active) setLoading(false); });
    }, 3000);
    window.addEventListener("focus", refresh);
    window.addEventListener("navigation-counts-updated", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      sync.dispose();
      refreshRef.current = () => {};
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("navigation-counts-updated", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [user?.id]);
  const open = async (notification: UserNotification) => {
    if (!notification.read) {
      try {
        const updated = await notificationAPI.markAsRead(notification.id);
        setNotifications(current => current.map(item => item.id === updated.id ? updated : item));
        window.dispatchEvent(new Event("viewing-notifications-updated"));
      } catch { /* Opening the appointment is still available if marking read fails. */ }
    }
    if (notification.targetUrl?.startsWith("/") && !notification.targetUrl.startsWith("//")) navigate(notification.targetUrl);
  };
  const markAll = async () => {
    setBusy(true); setError("");
    try {
      const updated = await Promise.all(notifications.filter(item => !item.read).map(item => notificationAPI.markAsRead(item.id)));
      const byId = new Map(updated.map(item => [item.id, item]));
      setNotifications(current => current.map(item => byId.get(item.id) || item));
      window.dispatchEvent(new Event("viewing-notifications-updated"));
    } catch (err) { setError(err instanceof Error ? err.message : "Chưa thể đánh dấu thông báo đã đọc."); }
    finally { setBusy(false); }
  };
  const unread = notifications.filter(item => !item.read).length;
  return <div className="viewing-page"><div className="viewing-shell max-w-5xl">
    <header className="viewing-heading"><div><span className="viewing-eyebrow"><CalendarDays size={16} />MOTIONX · THÔNG BÁO</span>
      <h1>Thông báo của bạn</h1><p>Yêu cầu mới, phản hồi, lịch xem xe và tiến độ trao đổi của bạn.</p></div>
      <div className="viewing-actions"><Link to="/viewings" className="viewing-secondary"><CalendarDays size={17} />Lịch xem xe</Link><Link to="/exchanges" className="viewing-secondary"><ArrowLeftRight size={17} />Trao đổi xe</Link></div></header>
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-slate-500">{unread ? unread + " thông báo chưa đọc" : "Bạn đã xem hết thông báo"}</p>
      <div className="viewing-actions"><button type="button" className="viewing-secondary" onClick={() => void load()} disabled={loading}><RefreshCw size={16} />Làm mới</button>
        <button type="button" className="viewing-secondary" onClick={() => void markAll()} disabled={busy || !unread}><CheckCheck size={17} />Đánh dấu đã đọc</button></div></div>
    {error && <p role="alert" className="viewing-alert mb-5">{error}</p>}
    {loading ? <div className="viewing-empty" role="status">Đang tải thông báo...</div>
      : !notifications.length ? <section className="viewing-empty"><CalendarDays size={40} /><h2>Chưa có thông báo</h2><p>Khi có yêu cầu mới hoặc phản hồi, thông báo sẽ xuất hiện tại đây.</p><Link to="/exchanges" className="viewing-primary">Xem đề nghị trao đổi</Link></section>
      : <div className="space-y-3">{notifications.map(notification => <button key={notification.id} type="button" onClick={() => void open(notification)}
        className={"w-full rounded-2xl border p-5 text-left transition hover:border-violet-400 hover:shadow-sm " + (notification.read ? "border-slate-200 bg-white" : "border-violet-300 bg-violet-50")}>
        <div className="flex items-start gap-4"><span className="mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-violet-100 text-violet-700">{notification.type === "EXCHANGE" ? <ArrowLeftRight size={20} /> : <CalendarDays size={20} />}</span>
          <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><span className="text-xs font-bold text-violet-600">{notification.type === "EXCHANGE" ? "Trao đổi xe" : notification.type === "APPOINTMENT" ? "Lịch xem xe" : "Thông báo"}</span>{!notification.read && <span className="rounded-full bg-violet-600 px-2 py-0.5 text-[10px] font-bold text-white">Mới</span>}</div>
            <h2 className="mt-2 text-base font-extrabold text-slate-900">{notification.title}</h2><p className="mt-2 text-sm leading-6 text-slate-600">{notification.message}</p>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><time className="text-xs text-slate-400">{new Date(notification.createdAt).toLocaleString("vi-VN")}</time>
              <span className="inline-flex items-center gap-1.5 text-sm font-bold text-violet-700">{notification.type === "EXCHANGE" ? "Xem trao đổi" : notification.type === "APPOINTMENT" ? "Xem lịch hẹn" : "Xem chi tiết"}<ArrowRight size={15} /></span></div></div>
        </div></button>)}</div>}
  </div></div>;
};
export default CustomerNotificationsPage;
