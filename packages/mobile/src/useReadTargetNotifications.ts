import { useEffect } from "react";
import { AppState } from "react-native";
import { request } from "./api";

// Reading one request must not clear reminders belonging to other requests.
export default function useReadTargetNotifications(token: string, pathname: string, type: string, requestId?: string) {
  useEffect(() => {
    if (!requestId) return;
    let active = true;
    let pending = false;
    const sync = async () => {
      if (!active || pending || (AppState.currentState && AppState.currentState !== "active")) return;
      pending = true;
      try {
        const items = await request<Array<{ id: number; type: string; read: boolean; targetUrl?: string }>>("/notifications", token);
        if (!active) return;
        const matching = items.filter(item => {
          if (item.read || item.type !== type || !item.targetUrl) return false;
          try { const url = new URL(item.targetUrl, "https://motionx.local"); return url.pathname === pathname && url.searchParams.get("request") === requestId; }
          catch { return false; }
        });
        await Promise.allSettled(matching.map(item => request(`/notifications/${item.id}/read`, token, { method: "PATCH" })));
      } catch { /* Keep unread state until the server confirms it. */ }
      finally { pending = false; }
    };
    void sync();
    const timer = setInterval(() => void sync(), 3000);
    const resume = AppState.addEventListener("change", state => { if (state === "active") void sync(); });
    return () => { active = false; clearInterval(timer); resume.remove(); };
  }, [token, pathname, type, requestId]);
}
