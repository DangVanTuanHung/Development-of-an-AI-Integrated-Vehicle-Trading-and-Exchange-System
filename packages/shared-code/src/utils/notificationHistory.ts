import type { NotificationPage, UserNotification } from "../types/notification";

export type NotificationPageLoader = (unread: boolean, beforeId?: number, signal?: AbortSignal) => Promise<NotificationPage>;

type State = NotificationPage & { unreadOnly: boolean; loading: boolean; loadingMore: boolean; error: string };

const empty: State = { items: [], nextBeforeId: null, unreadCount: 0, unreadOnly: false, loading: true, loadingMore: false, error: "" };

export function createNotificationHistory(load: NotificationPageLoader) {
  let current = empty;
  let latest: AbortController | undefined;
  let older: AbortController | undefined;
  let loadedOlder = false;
  const listeners = new Set<() => void>();
  const set = (updates: Partial<State>) => {
    current = { ...current, ...updates };
    listeners.forEach(listener => listener());
  };

  const cancel = () => {
    latest?.abort();
    older?.abort();
    latest = undefined;
    older = undefined;
  };
  const refresh = async () => {
    cancel();
    const controller = new AbortController();
    latest = controller;
    loadedOlder = false;
    set({ loading: true, loadingMore: false, error: "" });
    try {
      const page = await load(current.unreadOnly, undefined, controller.signal);
      if (!controller.signal.aborted) set(page);
    } catch {
      if (!controller.signal.aborted) set({ error: "Không thể tải thông báo." });
    } finally {
      if (latest === controller) {
        latest = undefined;
        set({ loading: false });
      }
    }
  };
  const refreshLatest = () => {
    if (!loadedOlder && !latest) void refresh();
  };
  const chooseUnread = (unreadOnly: boolean) => {
    if (unreadOnly === current.unreadOnly) return;
    set({ ...empty, unreadOnly });
    void refresh();
  };
  const loadMore = async () => {
    if (latest || older || current.nextBeforeId == null) return;
    const controller = new AbortController();
    older = controller;
    set({ loadingMore: true, error: "" });
    try {
      const page = await load(current.unreadOnly, current.nextBeforeId, controller.signal);
      if (controller.signal.aborted) return;
      loadedOlder = true;
      const present = new Set(current.items.map(item => item.id));
      set({ ...page, items: [...current.items, ...page.items.filter(item => !present.has(item.id))] });
    } catch {
      if (!controller.signal.aborted) set({ error: "Không thể tải thêm thông báo." });
    } finally {
      if (older === controller) {
        older = undefined;
        set({ loadingMore: false });
      }
    }
  };
  const markRead = (updated: UserNotification) => set({
    unreadCount: current.items.some(item => item.id === updated.id && !item.read)
      ? Math.max(0, current.unreadCount - 1) : current.unreadCount,
    items: current.unreadOnly ? current.items.filter(item => item.id !== updated.id)
      : current.items.map(item => item.id === updated.id ? updated : item),
  });

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    snapshot: () => current,
    cancel, refresh, refreshLatest, chooseUnread, loadMore, markRead,
  };
}
