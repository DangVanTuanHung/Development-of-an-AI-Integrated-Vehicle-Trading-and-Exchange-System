import { useEffect, useState } from "react";
import { apiClient } from "@ebike/shared-code/api";
import { loadNavigationCounts, navigationRefresher, type NavigationCounts } from "../../../shared-code/src/utils/navigationCounts";

export function useNavigationCounts(enabled: boolean, userId?: number | string) {
  const [counts, setCounts] = useState<NavigationCounts>({});
  useEffect(() => {
    setCounts({});
    if (!enabled || userId == null) return;
    const sync = navigationRefresher(
      () => loadNavigationCounts(async <T,>(path: string) => (await apiClient.get<T>(path)).data, userId),
      patch => setCounts(current => ({ ...current, ...patch })),
    );
    const refresh = () => { if (!document.hidden) void sync.refresh(true); };
    void sync.refresh();
    const timer = window.setInterval(() => { if (!document.hidden) void sync.refresh(); }, 3000);
    window.addEventListener("navigation-counts-updated", refresh);
    window.addEventListener("viewing-notifications-updated", refresh);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      sync.dispose();
      window.clearInterval(timer);
      window.removeEventListener("navigation-counts-updated", refresh);
      window.removeEventListener("viewing-notifications-updated", refresh);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [enabled, userId]);
  return enabled ? counts : {};
}
