import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { request } from "./api";
import MediaPreview from "./MediaPreview";
import { Action, Choices, ErrorNotice, Input, colors, errorMessage, ui } from "./ui";

type Ticket = { id: number; ticketCode: string; requesterName: string; requesterEmail: string; subject: string; message: string; status: string; priority: string; staffNote?: string; customerReply?: string; resolutionNote?: string; assignedTo?: string; listingTitle?: string; listingImageUrl?: string; history?: { actor: string; toStatus: string; note?: string; createdAt: string }[] };
const statusNames: Record<string, string> = { OPEN: "Mới tiếp nhận", IN_PROGRESS: "Đang xử lý", WAITING_CUSTOMER: "Chờ khách hàng", RESOLVED: "Đã giải quyết", CLOSED: "Đã đóng" };
const priorityNames: Record<string, string> = { LOW: "Thấp", NORMAL: "Bình thường", HIGH: "Cao", URGENT: "Khẩn cấp" };
const next: Record<string, string[]> = { OPEN: ["IN_PROGRESS"], IN_PROGRESS: ["WAITING_CUSTOMER", "RESOLVED"], WAITING_CUSTOMER: ["IN_PROGRESS"], RESOLVED: ["CLOSED", "IN_PROGRESS"], CLOSED: ["IN_PROGRESS"] };
const blank = (item: Ticket) => ({ status: item.status, priority: item.priority, staffNote: item.staffNote || "", customerReply: "", resolutionNote: item.resolutionNote || "" });

export default function StaffSupportScreen({ token, scope, ticketId }: { token: string; scope: "admin" | "manager"; ticketId?: string }) {
  const [items, setItems] = useState<Ticket[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [draft, setDraft] = useState<ReturnType<typeof blank> | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState(ticketId ? "ALL" : "ACTIVE");
  const [priorityFilter, setPriorityFilter] = useState("");
  const opened = useRef(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const results = await request<Ticket[]>(`/${scope}/support-tickets`, token);
      setItems(results);
      setError("");
      const target = results.find(item => String(item.id) === ticketId);
      if (target && !opened.current) {
        opened.current = true;
        setSelected(target.id);
        setDraft(blank(target));
      }
    }
    catch (cause) { setError(errorMessage(cause)); }
    finally { setLoading(false); setRefreshing(false); }
  }, [scope, token, ticketId]);
  useEffect(() => { void load(); }, [load]);
  const save = async (item: Ticket) => {
    if (!draft || busy) return;
    if (draft.status === "WAITING_CUSTOMER" && draft.status !== item.status && draft.customerReply.trim().length < 10) { setError("Nhập câu trả lời cho khách hàng, ít nhất 10 ký tự."); return; }
    if (["RESOLVED", "CLOSED"].includes(draft.status) && draft.status !== item.status && draft.resolutionNote.trim().length < 10) { setError("Ghi rõ kết quả xử lý, ít nhất 10 ký tự."); return; }
    setBusy(true); setError("");
    try { await request(`/${scope}/support-tickets/${item.id}`, token, { method: "PATCH", body: {
      status: draft.status, priority: draft.priority, staffNote: draft.staffNote,
      customerReply: draft.status === "WAITING_CUSTOMER" ? draft.customerReply : null,
      resolutionNote: ["RESOLVED", "CLOSED"].includes(draft.status) ? draft.resolutionNote : null,
    } }); setSelected(null); setDraft(null); await load(); }
    catch (cause) { setError(errorMessage(cause)); } finally { setBusy(false); }
  };
  const visible = items.filter(item => (!priorityFilter || item.priority === priorityFilter) && (filter === "ALL" || filter === "ACTIVE" && !["RESOLVED", "CLOSED"].includes(item.status) || item.status === filter)
    && `${item.ticketCode} ${item.subject} ${item.requesterName} ${item.listingTitle || ""}`.toLocaleLowerCase("vi").includes(query.toLocaleLowerCase("vi")));
  return <ScrollView contentContainerStyle={s.page} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />} keyboardShouldPersistTaps="handled">
    <Text style={ui.title}>Hỗ trợ khách hàng</Text><Text style={ui.muted}>Tiếp nhận, phản hồi và theo dõi yêu cầu trên mobile.</Text>
    <ErrorNotice text={error} />
    <TextInput accessibilityLabel="Tìm yêu cầu hỗ trợ" value={query} onChangeText={setQuery} placeholder="Mã, chủ đề hoặc người gửi" style={s.search} />
    <Choices label="Trạng thái" value={filter} options={[{ value: "ACTIVE", label: "Cần xử lý" }, { value: "ALL", label: "Tất cả" }, ...Object.entries(statusNames).map(([value, label]) => ({ value, label }))]} onChange={setFilter} />
    <Choices label="Lọc mức ưu tiên" value={priorityFilter}
      options={[{ value: "", label: "Mọi mức ưu tiên" }, ...Object.entries(priorityNames).map(([value, label]) => ({ value, label }))]} onChange={setPriorityFilter} />
    {ticketId && !loading && !error && !items.some(item => String(item.id) === ticketId) && <Text style={ui.muted}>Không tìm thấy yêu cầu hỗ trợ này.</Text>}
    {loading ? <ActivityIndicator color={colors.purple} /> : visible.map(item => <View key={item.id} style={s.card}>
      {item.listingImageUrl ? <MediaPreview uri={item.listingImageUrl} style={s.image} /> : null}
      <Text style={s.code}>{item.ticketCode} · {statusNames[item.status] || item.status}</Text>
      <Text style={s.title}>{item.subject}</Text><Text style={ui.muted}>{item.requesterName} · {item.requesterEmail} · Ưu tiên {priorityNames[item.priority] || item.priority}</Text>
      <Text style={ui.text}>{item.message}</Text>{item.listingTitle ? <Text style={ui.muted}>Tin liên quan: {item.listingTitle}</Text> : null}
      {item.customerReply ? <Text style={s.reply}>Đã trả lời: {item.customerReply}</Text> : null}
      {item.resolutionNote ? <Text style={s.reply}>Kết quả: {item.resolutionNote}</Text> : null}
      <Action title={selected === item.id ? "Đóng xử lý" : "Xử lý yêu cầu"} secondary onPress={() => { setSelected(selected === item.id ? null : item.id); setDraft(blank(item)); }} />
      {selected === item.id && draft ? <View style={s.editor}>
        <Choices label="Chuyển trạng thái" value={draft.status} options={[item.status, ...(next[item.status] || [])].map(value => ({ value, label: statusNames[value] || value }))} onChange={status => setDraft({ ...draft, status })} />
        <Choices label="Mức ưu tiên" value={draft.priority} options={Object.entries(priorityNames).map(([value, label]) => ({ value, label }))} onChange={priority => setDraft({ ...draft, priority })} />
        <Input label="Ghi chú nội bộ" value={draft.staffNote} onChangeText={staffNote => setDraft({ ...draft, staffNote })} multiline maxLength={5000} />
        {draft.status === "WAITING_CUSTOMER" ? <Input label="Trả lời khách hàng" value={draft.customerReply} onChangeText={customerReply => setDraft({ ...draft, customerReply })} multiline maxLength={5000} /> : null}
        {["RESOLVED", "CLOSED"].includes(draft.status) ? <Input label="Kết quả xử lý" value={draft.resolutionNote} onChangeText={resolutionNote => setDraft({ ...draft, resolutionNote })} multiline maxLength={5000} /> : null}
        <Action title={busy ? "Đang lưu..." : "Lưu xử lý"} disabled={busy} onPress={() => void save(item)} />
        {item.history?.length ? <View><Text style={s.code}>Lịch sử</Text>{item.history.map((event, index) => <Text key={index} style={ui.muted}>{event.actor} · {statusNames[event.toStatus] || event.toStatus} · {event.note || ""}</Text>)}</View> : null}
      </View> : null}
    </View>)}
    {!loading && !visible.length ? <Text style={s.empty}>Không có yêu cầu phù hợp.</Text> : null}
  </ScrollView>;
}
const s = StyleSheet.create({ page: { padding: 18, paddingBottom: 40 }, search: { backgroundColor: "white", borderWidth: 1, borderColor: "#ddd0ed", borderRadius: 13, padding: 12, marginVertical: 10 }, card: { backgroundColor: "white", borderWidth: 1, borderColor: "#e9ddf5", borderRadius: 16, padding: 15, marginBottom: 12 }, image: { width: "100%", height: 150, borderRadius: 12, marginBottom: 10 }, code: { color: colors.purple, fontWeight: "800", fontSize: 13, marginBottom: 6 }, title: { color: "#24133d", fontSize: 17, fontWeight: "800", marginBottom: 7 }, reply: { color: "#065f46", backgroundColor: "#ecfdf5", borderRadius: 9, padding: 10, marginTop: 10 }, editor: { borderTopWidth: 1, borderColor: "#e9ddf5", marginTop: 12, paddingTop: 12 }, empty: { color: "#756b80", textAlign: "center", padding: 24 } });
