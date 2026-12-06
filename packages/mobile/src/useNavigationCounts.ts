import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { loadNavigationCounts, navigationRefresher, type NavigationCounts } from "../../shared-code/src/utils/navigationCounts";
import { ApiError, request } from "./api";
import { subscribeNavigation } from "./navigationEvents";

export default function useNavigationCounts(token: string | null, userId?: number) {
  const [counts, setCounts] = useState<NavigationCounts>({});
  useEffect(() => {
    setCounts({});
    if (!token || userId == null) return;
    const sync = navigationRefresher(
      async () => {
        try {
          return await request<NavigationCounts>("/marketplace/navigation-counts", token);
        } catch (error) {
          if (!(error instanceof ApiError) || (error.status !== 404 && error.status !== 403)) throw error;
          return loadNavigationCounts(<T,>(path: string) => request<T>(path, token), userId);
        }
      },
      patch => setCounts(current => ({ ...current, ...patch })),
    );
    const refresh = () => { if (!AppState.currentState || AppState.currentState === "active") void sync.refresh(true); };
    void sync.refresh();
    const timer = setInterval(() => { if (!AppState.currentState || AppState.currentState === "active") void sync.refresh(); }, 3000);
    const unsubscribe = subscribeNavigation(refresh);
    const resume = AppState.addEventListener("change", state => { if (state === "active") refresh(); });
    return () => { sync.dispose(); clearInterval(timer); unsubscribe(); resume.remove(); };
  }, [token, userId]);
  return token ? counts : {};
}
