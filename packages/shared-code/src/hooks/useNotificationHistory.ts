import { useCallback, useEffect, useRef, useState } from "react";
import type { NotificationPage, UserNotification } from "../types/notification";

type LoadPage = (unread: boolean, beforeId?: number, signal?: AbortSignal) => Promise<NotificationPage>;

const empty: NotificationPage = { items: [], nextBeforeId: null, unreadCount: 0 };

export function useNotificationHistory(loadPage: LoadPage) {
  const [page, setPage] = useState<NotificationPage>(empty);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const older = useRef<AbortController | null>(null);
  const latest = useRef<AbortController | null>(null);
  const loadedOlder = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    latest.current = controller;
    setLoading(true);
    setLoadingMore(false);
    setError("");
    loadedOlder.current = false;
    void loadPage(unreadOnly, undefined, controller.signal).then(newPage => {
      if (!controller.signal.aborted) setPage(newPage);
    }).catch(() => {
      if (!controller.signal.aborted) setError("Không thể tải thông báo.");
    }).finally(() => {
      if (latest.current === controller) latest.current = null;
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => {
      controller.abort();
      older.current?.abort();
      older.current = null;
    };
  }, [loadPage, unreadOnly, reload]);

  const refresh = useCallback(() => setReload(value => value + 1), []);
  const refreshLatest = useCallback(() => {
    if (!loadedOlder.current && !latest.current) refresh();
  }, [refresh]);
  const chooseUnread = (value: boolean) => {
    if (value === unreadOnly) return;
    setPage(empty);
    setUnreadOnly(value);
  };
  const loadMore = async () => {
    if (latest.current || older.current || page.nextBeforeId == null) return;
    const controller = new AbortController();
    older.current = controller;
    setLoadingMore(true);
    setError("");
    try {
      const result = await loadPage(unreadOnly, page.nextBeforeId, controller.signal);
      if (controller.signal.aborted) return;
      loadedOlder.current = true;
      setPage(current => {
        const present = new Set(current.items.map(item => item.id));
        return { ...result, items: [...current.items, ...result.items.filter(item => !present.has(item.id))] };
      });
    } catch {
      if (!controller.signal.aborted) setError("Không thể tải thêm thông báo.");
    } finally {
      if (older.current === controller) {
        older.current = null;
        setLoadingMore(false);
      }
    }
  };
  const markRead = (updated: UserNotification) => setPage(current => ({
    ...current,
    unreadCount: current.items.some(item => item.id === updated.id && !item.read)
      ? Math.max(0, current.unreadCount - 1) : current.unreadCount,
    items: unreadOnly ? current.items.filter(item => item.id !== updated.id) : current.items.map(item => item.id === updated.id ? updated : item),
  }));

  return { ...page, unreadOnly, chooseUnread, loading, loadingMore, error, refresh, refreshLatest, loadMore, markRead };
}
