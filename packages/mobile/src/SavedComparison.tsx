import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { request, type Listing } from "./api";
import { Action, ErrorNotice, errorMessage, ui } from "./ui";

export default function SavedComparison({ token, selected, onSelect, disabled = false }: {
  disabled?: boolean; token: string; selected: Listing[]; onSelect: (items: Listing[]) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const lock = useRef(false);
  const alive = useRef(false);
  const version = selected.map(item => item.publicId).join(",");
  const current = useRef(version); current.current = version;
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const run = async (restore: boolean) => {
    if (lock.current || disabled) return;
    lock.current = true; setBusy(true); setError(""); setNotice("");
    const captured = version;
    try {
      if (restore) {
        const ids = await request<string[]>("/marketplace/discovery/comparison", token);
        const items = await Promise.all(ids.map(id => request<Listing>("/marketplace/listings/" + id, token)));
        if (alive.current && captured === current.current) {
          onSelect(items);
          setNotice(items.length ? "Đã mở danh sách so sánh đã lưu." : "Chưa có xe còn hiển thị trong danh sách đã lưu.");
        }
      } else {
        await request("/marketplace/discovery/comparison", token, { body: { ids: selected.map(item => item.publicId) } });
        if (alive.current) setNotice("Đã lưu danh sách so sánh vào tài khoản.");
      }
    } catch (cause) { if (alive.current) setError(errorMessage(cause)); }
    finally { lock.current = false; if (alive.current) setBusy(false); }
  };
  return <View style={ui.card}>
    <Action title="Lưu danh sách vào tài khoản" disabled={busy || disabled} secondary onPress={() => void run(false)} />
    <Action title="Mở danh sách đã lưu" disabled={busy || disabled} secondary onPress={() => void run(true)} />
    {notice ? <Text accessibilityRole="alert" style={ui.muted}>{notice}</Text> : null}
    <ErrorNotice text={error} />
  </View>;
}
