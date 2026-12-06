import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { priceText, request } from "./api";
import MediaPreview from "./MediaPreview";
import { Action, Choices, ErrorNotice, Input, colors, errorMessage, ui } from "./ui";

export type OperationsView = "overview" | "listings" | "reports" | "transactions";
type Row = Record<string, unknown>;
const LISTING_BATCH = 12;
type Decision = { row: Row; action: string };
const titles: Record<OperationsView, string> = { overview: "Tổng quan vận hành", listings: "Kiểm duyệt tin", reports: "Báo cáo tin đăng", transactions: "Giao dịch" };
const labels: Record<string, string> = { PENDING_REVIEW: "Chờ duyệt", PUBLISHED: "Đang hiển thị", REJECTED: "Cần sửa", SUSPENDED: "Đình chỉ", RESERVED: "Đang giao dịch", SOLD: "Đã bán", EXCHANGED: "Đã trao đổi", ARCHIVED: "Đã gỡ", OPEN: "Chờ xử lý", RESOLVED: "Đã xử lý", DISMISSED: "Đã bỏ qua", DISPUTED: "Tranh chấp", COMPLETED: "Hoàn tất", CANCELLED: "Đã hủy" };
const actionNames: Record<string, string> = { APPROVE: "Duyệt tin", REQUEST_EDIT: "Yêu cầu sửa", REJECT: "Từ chối", HIDE: "Ẩn tin", RESTORE: "Chuyển chờ duyệt", ACKNOWLEDGE: "Ghi nhận", DISMISS: "Bỏ qua", DISPUTE: "Mở tranh chấp", RESUME: "Kết thúc tranh chấp" };
const reasons = [
  ["MISSING_INFORMATION", "Thiếu thông tin"], ["INVALID_IMAGE", "Ảnh không phù hợp"], ["WRONG_CATEGORY", "Sai danh mục"],
  ["DUPLICATE_LISTING", "Tin trùng"], ["UNREALISTIC_PRICE", "Giá bất thường"], ["SUSPICIOUS_CONTENT", "Nội dung đáng ngờ"],
  ["INVALID_DOCUMENT", "Giấy tờ không hợp lệ"], ["OTHER", "Lý do khác"],
].map(([value, label]) => ({ value, label }));
const value = (row: Row, key: string) => String(row[key] ?? "");
const number = (row: Row, key: string) => Number(row[key] ?? 0);
const history = (raw: unknown): { actor?: string; status?: string; note?: string; createdAt?: string }[] => {
  try { const parsed: unknown = typeof raw === "string" ? JSON.parse(raw) : raw; return Array.isArray(parsed) ? parsed : []; }
  catch { return []; }
};

export default function StaffOperationsScreen({ token, view, staffId, onNavigate, onListing }: {
  token: string; view: OperationsView; staffId?: number; onNavigate: (view: OperationsView) => void; onListing: (id: string) => void;
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const [visibleLimit, setVisibleLimit] = useState(LISTING_BATCH);
  const [overview, setOverview] = useState<Row>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [decision, setDecision] = useState<Decision | null>(null);
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("MISSING_INFORMATION");
  const [expanded, setExpanded] = useState("");

  const load = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const result = await request<Row | Row[]>(`/manager/marketplace/${view}`, token);
      if (view === "overview") setOverview(result as Row); else setRows(result as Row[]);
      setError("");
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setLoading(false); setRefreshing(false); }
  }, [token, view]);
  useEffect(() => { setLoading(true); setRows([]); setStatus(""); setDecision(null); void load(); }, [load]);

  useEffect(() => { setVisibleLimit(LISTING_BATCH); }, [view, query, status]);

  const submit = async () => {
    if (!decision || busy) return;
    const { row, action } = decision;
    if (action !== "APPROVE" && note.trim().length < (view === "reports" ? 10 : 1)) { setError(view === "reports" ? "Ghi chú cần ít nhất 10 ký tự." : "Nhập lý do xử lý."); return; }
    setBusy(true); setError(""); setSuccess("");
    const path = view === "listings" ? `listings/${value(row, "publicId")}/moderate`
      : view === "reports" ? `reports/${value(row, "id")}/resolve`
      : `transactions/${value(row, "publicId")}/${action === "RESUME" ? "resume" : "dispute"}`;
    try {
      await request(`/manager/marketplace/${path}`, token, { body: { action, reason: view === "listings" && action !== "APPROVE" ? reason : undefined, note: note.trim() } });
      setDecision(null); setNote(""); setSuccess("Đã lưu kết quả xử lý."); await load();
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setBusy(false); }
  };

  const actions = (row: Row) => {
    if (staffId != null && [row.sellerId, row.reporterId, row.buyerId].some(id => id != null && Number(id) === staffId)) return [];
    if (view === "listings") return row.status === "PENDING_REVIEW" ? ["APPROVE", "REQUEST_EDIT", "REJECT"] : row.status === "PUBLISHED" ? ["HIDE"] : row.status === "SUSPENDED" ? ["RESTORE"] : [];
    if (view === "reports") return row.status === "OPEN"
      ? row.listingStatus === "PUBLISHED" ? ["HIDE", "DISMISS"] : ["ACKNOWLEDGE", "DISMISS"]
      : [];
    if (view === "transactions") return row.status === "DISPUTED" ? ["RESUME"] : ["COMPLETED", "CANCELLED", "REFUNDED"].includes(value(row, "status")) ? [] : ["DISPUTE"];
    return [];
  };
  const filtered = rows.filter(row => (!status || row.status === status) &&
    [row.title, row.listingTitle, row.seller, row.sellerUsername, row.reporter, row.transactionNumber, row.publicId].join(" ").toLocaleLowerCase("vi").includes(query.trim().toLocaleLowerCase("vi")));
  const statusOptions = [{ value: "", label: "Tất cả" }, ...Array.from(new Set(rows.map(row => value(row, "status")))).filter(Boolean).map(item => ({ value: item, label: labels[item] || item }))];

  return <ScrollView contentContainerStyle={s.page} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />} keyboardShouldPersistTaps="handled">
    <Text style={ui.title}>{titles[view]}</Text>
    <Text style={ui.muted}>Dữ liệu đồng bộ với web. Kéo xuống để cập nhật.</Text>
    <ErrorNotice text={error} />{success ? <Text style={s.success}>{success}</Text> : null}
    {view === "overview" ? <>
      {loading ? <ActivityIndicator color={colors.purple} /> : <View style={s.stats}>{[
        ["Tin chờ duyệt", "pendingListings", "listings"], ["Tin đang hiển thị", "activeListings", "listings"],
        ["Báo cáo mở", "openReports", "reports"], ["Giao dịch đang xử lý", "activeTransactions", "transactions"],
        ["Tranh chấp", "disputedTransactions", "transactions"], ["Giao dịch hoàn tất", "completedTransactions", "transactions"],
      ].map(([label, key, target]) => <Pressable accessibilityRole="button" accessibilityLabel={label} key={key} style={s.stat} onPress={() => onNavigate(target as OperationsView)}><Text style={s.statValue}>{value(overview, key) || "0"}</Text><Text style={s.statLabel}>{label}</Text></Pressable>)}</View>}
      <Action title="Kiểm duyệt tin" onPress={() => onNavigate("listings")} /><Action title="Xử lý báo cáo" secondary onPress={() => onNavigate("reports")} /><Action title="Giao dịch" secondary onPress={() => onNavigate("transactions")} />
    </> : <>
      <TextInput accessibilityLabel="Tìm kiếm vận hành" value={query} onChangeText={setQuery} placeholder="Tìm tin, người dùng hoặc mã giao dịch" style={s.search} />
      <Choices label="Trạng thái" value={status} options={statusOptions} onChange={setStatus} />
      {loading ? <ActivityIndicator color={colors.purple} /> : filtered.length ? filtered.slice(0, visibleLimit).map(row => {
        const key = value(row, "publicId") || value(row, "id");
        const title = value(row, "title") || value(row, "listingTitle") || value(row, "transactionNumber") || `#${key}`;
        const image = value(row, "imageUrl") || (Array.isArray(row.images) ? String(row.images[0] || "") : "");
        const listingId = view === "listings" ? value(row, "publicId") : value(row, "listingPublicId");
        return <View key={key} style={s.card}>
          {image ? <MediaPreview uri={image} style={s.image} /> : null}
          <Text style={s.cardTitle}>{title}</Text><Text style={s.badge}>{labels[value(row, "status")] || value(row, "status")}</Text>
          <Text style={ui.muted}>{[row.sellerUsername || row.seller, row.reporter, row.province].filter(Boolean).join(" · ")}</Text>
          {view === "listings" ? <><Text style={ui.text}>{value(row, "categoryName")} · {priceText(number(row, "price"))}</Text><Text style={ui.muted}>{value(row, "description").slice(0, expanded === key ? 2000 : 180)}</Text></> : null}
          {view === "reports" ? <Text style={ui.text}>{value(row, "reasonCode")}: {value(row, "details")}</Text> : null}
          {view === "transactions" ? <Text style={ui.text}>Người mua: {value(row, "buyer")} · Người bán: {value(row, "seller")}</Text> : null}
          {listingId ? <Action title="Xem tin" secondary onPress={() => onListing(listingId)} /> : null}
          {view !== "reports" ? <Action title={expanded === key ? "Thu gọn" : "Xem chi tiết"} secondary onPress={() => setExpanded(expanded === key ? "" : key)} /> : null}
          {expanded === key && view === "listings" && Array.isArray(row.images) ? <ScrollView horizontal showsHorizontalScrollIndicator={false}>{row.images.map((uri, index) => <MediaPreview key={index} uri={String(uri)} style={s.extraImage} />)}</ScrollView> : null}
          {expanded === key && view === "transactions" ? <View>{history(row.history).map((event, index) => <Text key={index} style={ui.muted}>{labels[event.status || ""] || event.status} · {event.actor || "Hệ thống"} · {event.note || ""}</Text>)}</View> : null}
          <View style={ui.wrap}>{actions(row).map(action => <Pressable key={action} accessibilityRole="button" accessibilityLabel={`${actionNames[action]} ${title}`} onPress={() => { setDecision({ row, action }); setNote(""); setError(""); }} style={s.action}><Text style={s.actionText}>{actionNames[action]}</Text></Pressable>)}</View>
          {decision?.row === row ? <View style={s.decision}>
            <Text style={s.cardTitle}>{actionNames[decision.action]}</Text>
            {view === "listings" && decision.action !== "APPROVE" ? <Choices label="Lý do" value={reason} options={reasons} onChange={setReason} /> : null}
            {decision.action !== "APPROVE" ? <Input label="Ghi chú xử lý" value={note} onChangeText={setNote} multiline maxLength={2000} /> : <Text style={ui.muted}>Xác nhận tin và hình ảnh đủ điều kiện công khai.</Text>}
            <View style={ui.wrap}><Action title="Hủy" secondary onPress={() => setDecision(null)} /><Action title={busy ? "Đang lưu..." : "Xác nhận"} disabled={busy} onPress={() => void submit()} /></View>
          </View> : null}
          {view === "reports" && row.evidenceUrl ? <Action title="Xem chứng cứ" secondary onPress={() => void Linking.openURL(value(row, "evidenceUrl"))} /> : null}
        </View>;
      }) : <Text style={s.empty}>Không có dữ liệu phù hợp.</Text>}
      {!loading && visibleLimit < filtered.length ? <Action title={"Xem thêm (" + visibleLimit + "/" + filtered.length + ")"} secondary onPress={() => setVisibleLimit(limit => limit + LISTING_BATCH)} /> : null}
    </>}
  </ScrollView>;
}

const s = StyleSheet.create({ page: { padding: 18, paddingBottom: 40 }, stats: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginVertical: 14 }, stat: { width: "47%", minHeight: 100, borderRadius: 17, padding: 15, backgroundColor: "white", borderWidth: 1, borderColor: "#e9ddf5" }, statValue: { color: colors.purple, fontSize: 27, fontWeight: "900" }, statLabel: { color: "#51465e", fontSize: 13, marginTop: 5 }, search: { backgroundColor: "white", borderWidth: 1, borderColor: "#ddd0ed", borderRadius: 13, padding: 12, marginVertical: 10 }, card: { backgroundColor: "white", borderWidth: 1, borderColor: "#e9ddf5", borderRadius: 17, padding: 15, marginBottom: 13 }, image: { width: "100%", height: 180, borderRadius: 12, marginBottom: 10 }, extraImage: { width: 210, height: 145, borderRadius: 10, marginRight: 8, marginVertical: 8 }, cardTitle: { color: "#24133d", fontSize: 17, fontWeight: "800", marginBottom: 6 }, badge: { color: colors.purple, fontWeight: "800", marginBottom: 8 }, action: { borderWidth: 1, borderColor: "#c4b5fd", borderRadius: 10, padding: 10, marginTop: 8 }, actionText: { color: colors.purple, fontWeight: "700" }, decision: { borderTopWidth: 1, borderColor: "#ede9f4", marginTop: 15, paddingTop: 13 }, empty: { color: "#756b80", textAlign: "center", padding: 25 }, success: { backgroundColor: "#ecfdf5", color: "#047857", borderRadius: 10, padding: 12, marginBottom: 10 } });
