import { useEffect, useRef, useState } from "react";
import { Alert, Text, View } from "react-native";
import { request, priceText, type Listing } from "./api";
import { Action, ErrorNotice, errorMessage, ui } from "./ui";

export default function RecentViews({ token, onDetail }: { token: string; onDetail: (id: string) => void }) {
  const [items, setItems] = useState<Listing[]>([]);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  const lock = useRef(false);
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    const captured = generation.current;
    const controller = new AbortController();
    void request<Listing[]>("/marketplace/discovery/recent", token, { signal: controller.signal })
      .then(value => { if (!controller.signal.aborted && captured === generation.current) { setItems(value); setError(""); } })
      .catch(cause => { if (!controller.signal.aborted) setError(errorMessage(cause)); });
    return () => { active.current = false; controller.abort(); };
  }, [token, attempt]);
  const clear = async () => {
    if (lock.current) return;
    lock.current = true; generation.current++; setBusy(true); setError("");
    try { await request("/marketplace/discovery/recent", token, { method: "DELETE" }); if (active.current) setItems([]); }
    catch (cause) { if (active.current) setError(errorMessage(cause)); }
    finally { lock.current = false; if (active.current) setBusy(false); }
  };
  return <View style={ui.card}>
    <Text style={ui.heading}>Xe đã xem gần đây</Text>
    <ErrorNotice text={error} />
    {error ? <Action title="Thử tải lại xe đã xem" disabled={busy} secondary onPress={() => setAttempt(value => value + 1)} /> : null}
    {items.map(item => <View key={item.publicId}>
      <Action title={item.title} secondary onPress={() => onDetail(item.publicId)} />
      <Text style={ui.muted}>{priceText(item.price)}</Text>
    </View>)}
    {items.length ? <Action title="Xóa lịch sử xe đã xem" secondary disabled={busy}
      onPress={() => Alert.alert("Xóa lịch sử?", "Xóa danh sách xe đã xem của tài khoản này?", [
        { text: "Giữ lại", style: "cancel" }, { text: "Xóa lịch sử", style: "destructive", onPress: () => void clear() },
      ])} /> : <Text style={ui.muted}>Chưa có xe đã xem.</Text>}
  </View>;
}
