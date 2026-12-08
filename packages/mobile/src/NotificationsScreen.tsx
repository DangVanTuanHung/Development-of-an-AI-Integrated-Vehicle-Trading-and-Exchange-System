import { navigationRefresher } from "../../shared-code/src/utils/navigationCounts";
import { subscribeNavigation } from "./navigationEvents";
import { useEffect, useState } from "react";
import { AppState, Pressable, Text, View } from "react-native";
import { request } from "./api";
import { Action, ErrorNotice, Loading, Screen, errorMessage, ui } from "./ui";
import Icon from "./Icon";
type Notification = { id: number; title: string; message: string; type: string; read: boolean; createdAt: string; targetUrl?: string };
export default function NotificationsScreen({ token, onOpen }: { token: string; onOpen: (path: string, title: string) => void }) {
  const [items, setItems] = useState<Notification[]>([]); const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setItems([]);
    setLoading(true);
    const sync = navigationRefresher(async () => {
      try { return await request<Notification[]>("/notifications", token); }
      catch (cause) { if (active) setError(errorMessage(cause)); throw cause; }
    }, value => { setItems(value); setError(""); });
    const refresh = () => {
      if (!AppState.currentState || AppState.currentState === "active") void sync.refresh(true).finally(() => { if (active) setLoading(false); });
    };
    refresh();
    const timer = setInterval(() => {
      if (!AppState.currentState || AppState.currentState === "active") void sync.refresh().finally(() => { if (active) setLoading(false); });
    }, 3000);
    const unsubscribe = subscribeNavigation(refresh);
    const resume = AppState.addEventListener("change", state => { if (state === "active") refresh(); });
    return () => { active = false; sync.dispose(); clearInterval(timer); unsubscribe(); resume.remove(); };
  }, [token, retry]);
  const open = async (item: Notification) => { if (!item.read) { try { await request("/notifications/" + item.id + "/read", token, { method: "PATCH" }); setItems(current => current.map(value => value.id === item.id ? { ...value, read: true } : value)); } catch { /* The target remains available when marking read is temporarily unavailable. */ } } if (item.targetUrl?.startsWith("/")) onOpen(item.targetUrl, item.title); };
  const allRead = async () => { setBusy(true); setError(""); try { await request("/notifications/read-all", token, { method: "PATCH" }); setItems(current => current.map(item => ({ ...item, read: true }))); } catch (cause) { setError(errorMessage(cause)); } finally { setBusy(false); } };
  return <Screen title="Thông báo" subtitle="Yêu cầu mới, phản hồi và tiến độ giao dịch của bạn."><Action title="Làm mới thông báo" secondary onPress={() => setRetry(value => value + 1)} /><Action title="Đánh dấu tất cả đã đọc" secondary disabled={busy || !items.some(item => !item.read)} onPress={() => void allRead()} /><ErrorNotice text={error} />{loading ? <Loading /> : null}{items.map(item => <Pressable key={item.id} style={[ui.card, !item.read && { backgroundColor: "#f2e9ff", borderColor: "#c4a4e5" }]} onPress={() => void open(item)}><View style={ui.wrap}><Icon name={item.type === "EXCHANGE" ? "swap-horizontal-outline" : item.type === "APPOINTMENT" ? "calendar-outline" : "notifications-outline"} /><Text style={[ui.heading, { flex: 1, marginVertical: 0 }]}>{item.title}</Text>{!item.read ? <Text style={{ color: "#7c3aed", fontSize: 11, fontWeight: "800" }}>Mới</Text> : null}</View><Text style={ui.text}>{item.message}</Text><Text style={ui.muted}>{new Date(item.createdAt).toLocaleString("vi-VN")}</Text></Pressable>)}{!items.length && !loading ? <Text style={ui.muted}>Bạn chưa có thông báo mới.</Text> : null}</Screen>;
}
