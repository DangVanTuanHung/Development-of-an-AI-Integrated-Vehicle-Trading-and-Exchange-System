import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { notificationAPI } from "@ebike/shared-code/api";
import type { UserNotification } from "@ebike/shared-code/types";

export function useViewingNotifications(
  enabled: boolean, userId: number | string | undefined, unreadViewings: number, unreadExchanges: number,
) {
  const navigate = useNavigate();
  const location = useLocation();
  const [items, setItems] = useState<UserNotification[]>([]);
  const [dismissed, setDismissed] = useState<number[]>([]);
  const marking = useRef(new Set<number>());
  useEffect(() => {
    setItems([]);
    setDismissed([]);
  }, [enabled, userId]);
  useEffect(() => {
    if (!enabled || unreadViewings + unreadExchanges === 0) {
      setItems([]);
      return;
    }
    let active = true;
    let pending = false;
    const load = async () => {
      if (pending || document.hidden) return;
      pending = true;
      try {
        const result = await notificationAPI.list();
        if (active) setItems(result.filter(item => ["APPOINTMENT", "EXCHANGE"].includes(item.type) && !item.read)
          .sort((a, b) => b.id - a.id));
      } catch { /* Keep the last successful unread state during transient failures. */ }
      finally { pending = false; }
    };
    void load();
    const timer = window.setInterval(() => void load(), 5000);
    const sync = () => void load();
    window.addEventListener("focus", sync);
    window.addEventListener("viewing-notifications-updated", sync);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", sync);
      window.removeEventListener("viewing-notifications-updated", sync);
    };
  }, [enabled, userId, unreadViewings, unreadExchanges]);
  useEffect(() => {
    if (!enabled || !["/viewings", "/exchanges"].includes(location.pathname)) return;
    const requestId = new URLSearchParams(location.search).get("request");
    if (!requestId) return;
    const type = location.pathname === "/viewings" ? "APPOINTMENT" : "EXCHANGE";
    const matching = items.filter(item => {
      if (item.type !== type || !item.targetUrl || marking.current.has(item.id)) return false;
      try {
        const target = new URL(item.targetUrl, window.location.origin);
        return target.pathname === location.pathname && target.searchParams.get("request") === requestId;
      } catch { return false; }
    });
    if (!matching.length) return;
    matching.forEach(item => marking.current.add(item.id));
    void Promise.allSettled(matching.map(item => notificationAPI.markAsRead(item.id))).then(results => {
      const marked = new Set(matching.filter((_, index) => results[index].status === "fulfilled").map(item => item.id));
      if (marked.size) {
        setItems(current => current.filter(item => !marked.has(item.id)));
        window.dispatchEvent(new Event("viewing-notifications-updated"));
      }
    }).finally(() => matching.forEach(item => marking.current.delete(item.id)));
  }, [enabled, items, location.pathname, location.search]);
  const latestViewing = enabled && location.pathname !== "/notifications"
    ? items.find(item => item.type === "APPOINTMENT" && !dismissed.includes(item.id)) : undefined;
  const dismissViewingToast = () => setDismissed(current => [
    ...new Set([...current, ...items.filter(item => item.type === "APPOINTMENT").map(item => item.id)])
  ]);
  useEffect(() => {
    if (!latestViewing) return;
    const timer = window.setTimeout(dismissViewingToast, 3000);
    return () => window.clearTimeout(timer);
  }, [latestViewing?.id]);
  return {
    unreadViewings: enabled ? items.filter(item => item.type === "APPOINTMENT").length : 0,
    unreadExchanges: enabled ? items.filter(item => item.type === "EXCHANGE").length : 0,
    latestViewing,
    dismissViewing: dismissViewingToast,
    openViewing: async (item: UserNotification) => {
      // Navigation remains available if marking as read temporarily fails.
      try {
        await notificationAPI.markAsRead(item.id);
        setItems(current => current.filter(value => value.id !== item.id));
        window.dispatchEvent(new Event("viewing-notifications-updated"));
      } catch { /* The next refresh retains the unread reminder. */ }
      dismissViewingToast();
      navigate(item.targetUrl?.startsWith("/viewings?request=") ? item.targetUrl : "/viewings");
    }
  };
}
