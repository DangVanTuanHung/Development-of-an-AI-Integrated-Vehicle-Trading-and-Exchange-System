import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AppState, Pressable, Text, View } from "react-native";
import { createNotificationHistory } from "../../shared-code/src/utils/notificationHistory";
import type { NotificationPage, UserNotification } from "../../shared-code/src/types/notification";
import { internalNotificationTarget } from "../../shared-code/src/utils/notificationTargets";
import { subscribeNavigation } from "./navigationEvents";
import { request } from "./api";
import { Action, Choices, ErrorNotice, Loading, Screen, errorMessage, ui } from "./ui";
import Icon from "./Icon";

export default function NotificationsScreen({ token, onOpen }: { token: string; onOpen: (path: string, title: string) => void }) {
  const loadPage = useCallback((unread: boolean, beforeId?: number, signal?: AbortSignal) => {
    const query = new URLSearchParams({ unread: String(unread), limit: "20" });
    if (beforeId != null) query.set("beforeId", String(beforeId));
    return request<NotificationPage>("/notifications/page?" + query, token, { signal });
  }, [token]);
  const history = useMemo(() => createNotificationHistory(loadPage), [loadPage]);
  const inbox = { ...useSyncExternalStore(history.subscribe, history.snapshot), ...history };
  useEffect(() => { void history.refresh(); return history.cancel; }, [history]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const opening = useRef(new Set<number>());
  const { refreshLatest } = inbox;
  useEffect(() => {
    const refresh = () => {
      if (!AppState.currentState || AppState.currentState === "active") refreshLatest();
    };
    const timer = setInterval(refresh, 30000);
    const unsubscribe = subscribeNavigation(refresh);
    const resume = AppState.addEventListener("change", state => { if (state === "active") refresh(); });
    return () => { clearInterval(timer); unsubscribe(); resume.remove(); };
  }, [refreshLatest]);

  const open = async (item: UserNotification) => {
    if (opening.current.has(item.id)) return;
    opening.current.add(item.id);
    try {
      if (!item.read) {
        try {
          const updated = await request<UserNotification>("/notifications/" + item.id + "/read", token, { method: "PATCH" });
          inbox.markRead(updated);
        } catch { setError("Chưa cập nhật được trạng thái đã đọc."); }
      }
      const target = internalNotificationTarget(item.targetUrl);
      if (target) onOpen(target, item.title);
    } finally {
      opening.current.delete(item.id);
    }
  };

  const allRead = async () => {
    setBusy(true); setError("");
    try {
      await request("/notifications/read-all", token, { method: "PATCH" });
      inbox.refresh();
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setBusy(false); }
  };

  return <Screen title="Thông báo">
    <Text style={ui.muted}>{inbox.unreadCount} thông báo chưa đọc</Text>
    <Choices label="Lọc thông báo" value={inbox.unreadOnly ? "unread" : "all"}
      options={[{ value: "all", label: "Tất cả" }, { value: "unread", label: "Chưa đọc" }]}
      onChange={value => inbox.chooseUnread(value === "unread")} />
    <Action title="Làm mới thông báo" secondary disabled={inbox.loading} onPress={() => { setError(""); inbox.refresh(); }} />
    <Action title="Đánh dấu tất cả đã đọc" secondary disabled={busy || !inbox.unreadCount} onPress={() => void allRead()} />
    <ErrorNotice text={error || inbox.error} />
    {inbox.loading && <Loading />}
    {inbox.items.map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={item.title}
      style={[ui.card, !item.read && { backgroundColor: "#f2e9ff", borderColor: "#c4a4e5" }]} onPress={() => void open(item)}>
      <View style={ui.wrap}>
        <Icon name={item.type === "EXCHANGE" ? "swap-horizontal-outline" : item.type === "APPOINTMENT" ? "calendar-outline" : "notifications-outline"} />
        <Text style={[ui.heading, { flex: 1, marginVertical: 0 }]}>{item.title}</Text>
        {!item.read && <Text style={ui.label}>Mới</Text>}
      </View>
      <Text style={ui.text}>{item.message}</Text>
      <Text style={ui.muted}>{new Date(item.createdAt).toLocaleString("vi-VN")}</Text>
    </Pressable>)}
    {inbox.nextBeforeId != null && !inbox.loading &&
      <Action title={inbox.loadingMore ? "Đang tải..." : "Xem thêm thông báo"} secondary disabled={inbox.loadingMore} onPress={() => void inbox.loadMore()} />}
    {!inbox.items.length && !inbox.loading && !inbox.error && <Text style={ui.muted}>{inbox.unreadOnly ? "Không có thông báo chưa đọc." : "Bạn chưa có thông báo."}</Text>}
  </Screen>;
}
