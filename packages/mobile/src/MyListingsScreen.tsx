import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, AppState, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, TextInput, View } from "react-native";
import { Listing, priceText, request, webOrigin } from "./api";
import MediaPreview from "./MediaPreview";
import ListingStatistics from "./ListingStatistics";
import { listingManagementActions, listingManagementLabels, type ListingManagementAction } from "../../shared-code/src/utils/marketplaceListingManagement";
import { Action, ErrorNotice, colors, errorMessage } from "./ui";

type OwnListing = Listing & { viewCount?: number; createdAt?: string; moderationNote?: string };
type Filter = "ACTIVE" | "ALL" | "PUBLISHED" | "PENDING_REVIEW" | "DRAFT" | "REJECTED" | "ARCHIVED" | "HIDDEN" | "EXPIRED";
const editable = new Set(["DRAFT", "REJECTED", "PUBLISHED", "PENDING_REVIEW"]);
const publishable = new Set(["DRAFT", "REJECTED"]);
const statusText: Record<string, string> = {
  DRAFT: "Bản nháp", PENDING_REVIEW: "Chờ duyệt", PUBLISHED: "Đang hiển thị",
  REJECTED: "Cần chỉnh sửa", SUSPENDED: "Đình chỉ", RESERVED: "Đang giao dịch",
  HIDDEN: "Đã ẩn", SOLD: "Đã bán", EXCHANGED: "Đã trao đổi", EXPIRED: "Hết hạn", ARCHIVED: "Đã gỡ",
};
const filters: { value: Filter; label: string }[] = [
  { value: "ACTIVE", label: "Đang quản lý" }, { value: "PUBLISHED", label: "Đang bán" },
  { value: "PENDING_REVIEW", label: "Chờ duyệt" }, { value: "DRAFT", label: "Bản nháp" },
  { value: "REJECTED", label: "Cần sửa" }, { value: "ARCHIVED", label: "Đã gỡ" },
  { value: "HIDDEN", label: "Đã ẩn" }, { value: "EXPIRED", label: "Hết hạn" },
  { value: "ALL", label: "Tất cả" },
];

export default function MyListingsScreen({ token, listingId, onCreate, onEdit, onPreview }: {
  token: string; listingId?: string; onCreate: () => void; onEdit: (id: string) => void; onPreview: (id: string) => void;
}) {
  const [items, setItems] = useState<OwnListing[]>([]);
  const [filter, setFilter] = useState<Filter>("ACTIVE");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [workingId, setWorkingId] = useState("");
  const [error, setError] = useState("");
  const [statsId, setStatsId] = useState("");
  const loadingRef = useRef(false);
  const mutationRef = useRef(false);
  const revision = useRef(0);

  const load = useCallback(async (manual = false) => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    if (manual) setRefreshing(true);
    try {
      const snapshot = revision.current;
      const loaded = await request<OwnListing[]>("/marketplace/seller/listings", token);
      if (snapshot === revision.current) setItems(loaded);
      setError("");
    } catch (cause) { setError(errorMessage(cause)); }
    finally { loadingRef.current = false; setLoading(false); setRefreshing(false); }
  }, [token]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => { if (AppState.currentState === "active") void load(); }, 30000);
    const resume = AppState.addEventListener("change", state => { if (state === "active") void load(); });
    return () => { clearInterval(timer); resume.remove(); };
  }, [load]);

  const changeStatus = async (item: OwnListing, action: "publish" | "withdraw" | `manage/${ListingManagementAction}`) => {
    if (mutationRef.current) return;
    mutationRef.current = true;
    revision.current++;
    setWorkingId(item.publicId); setError("");
    try {
      const updated = await request<OwnListing>(`/marketplace/listings/${item.publicId}/${action}`, token, { method: "POST" });
      revision.current++;
      setItems(current => current.map(value => value.publicId === item.publicId ? updated : value));
      if (action === "withdraw") setFilter("ACTIVE");
    } catch (cause) { setError(errorMessage(cause)); }
    finally { mutationRef.current = false; setWorkingId(""); }
  };

  const confirmRemove = (item: OwnListing) => Alert.alert("Gỡ tin đăng?",
    `Tin “${item.title}” sẽ ngừng hiển thị và chuyển vào mục Đã gỡ. Lịch sử liên quan vẫn được giữ.`, [
      { text: "Giữ tin", style: "cancel" },
      { text: "Xóa / gỡ tin", style: "destructive", onPress: () => { void changeStatus(item, "withdraw"); } },
    ]);

  const matches = (item: OwnListing) => (filter === "ALL" || filter === "ACTIVE" && item.status !== "ARCHIVED" || item.status === filter)
    && (!query.trim() || `${item.title} ${item.province} ${item.district || ""}`.toLocaleLowerCase("vi-VN").includes(query.trim().toLocaleLowerCase("vi-VN")));
  const visible = items.filter(item => item.publicId === listingId || matches(item)).sort((a, b) => Number(b.publicId === listingId) - Number(a.publicId === listingId));
  const count = (value: Filter) => items.filter(item => value === "ALL" || value === "ACTIVE" && item.status !== "ARCHIVED" || item.status === value).length;

  return <ScrollView style={s.screen} contentContainerStyle={s.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />} keyboardShouldPersistTaps="handled">
    <Text style={s.title}>Tin của tôi</Text>
    <Text style={s.subtitle}>Xem ảnh, trạng thái và quản lý tin đăng trên cả web lẫn mobile.</Text>
    <Action title="+ Đăng tin mới" onPress={onCreate} />
    <ErrorNotice text={error} />
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.filters} contentContainerStyle={s.filterContent}>
      {filters.map(option => <Pressable key={option.value} accessibilityRole="button" accessibilityLabel={`Lọc ${option.label}`} accessibilityState={{ selected: filter === option.value }} onPress={() => setFilter(option.value)} style={[s.filter, filter === option.value && s.filterActive]}><Text style={[s.filterText, filter === option.value && s.filterTextActive]}>{option.label} · {count(option.value)}</Text></Pressable>)}
    </ScrollView>
    <TextInput accessibilityLabel="Tìm tin đăng" value={query} onChangeText={setQuery} placeholder="Tìm theo tên xe hoặc khu vực" placeholderTextColor="#9a8da8" style={s.search} />
    {loading ? <ActivityIndicator color={colors.purple} style={s.loading} /> : visible.length ? visible.map(item => {
      const image = item.imageUrl || item.images?.[0];
      const canEdit = editable.has(item.status);
      const canPublish = publishable.has(item.status);
      return <View key={item.publicId} style={s.card}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Xem tin ${item.title}`} onPress={() => onPreview(item.publicId)}>
          {image ? <MediaPreview uri={image} style={s.image} /> : <View style={[s.image, s.placeholder]}><Text style={s.placeholderText}>Chưa có ảnh</Text></View>}
          <View style={s.body}>
            {item.publicId === listingId && <Text style={s.status}>Tin đang xem</Text>}
            <Text style={s.status}>{statusText[item.status] || item.status}</Text>
            <Text style={s.name} numberOfLines={2}>{item.title}</Text>
            <Text style={s.price}>{priceText(item.price)}</Text>
            <Text style={s.meta}>{[item.district, item.province].filter(Boolean).join(", ") || "Chưa có khu vực"}{item.viewCount != null ? ` · ${item.viewCount} lượt xem` : ""}</Text>
            {item.moderationNote && ["REJECTED", "SUSPENDED"].includes(item.status) ? <Text style={s.moderation}>{item.moderationNote}</Text> : null}
          </View>
        </Pressable>
        <View style={s.actions}>
          {listingManagementActions(item.status).map(action => <Action key={action} title={listingManagementLabels[action].label}
            secondary disabled={!!workingId} onPress={() => Alert.alert(listingManagementLabels[action].label,
              listingManagementLabels[action].confirmation, [
                { text: "Quay lại", style: "cancel" },
                { text: "Xác nhận", onPress: () => void changeStatus(item, "manage/" + action as `manage/${ListingManagementAction}`) },
              ])} />)}
          <Action title={statsId === item.publicId ? "Đóng thống kê" : "Xem thống kê"} secondary
            onPress={() => setStatsId(statsId === item.publicId ? "" : item.publicId)} />
          <Pressable accessibilityRole="button" accessibilityLabel={`${item.status === "PUBLISHED" ? "Xem tin" : "Xem trước"} ${item.title}`} onPress={() => onPreview(item.publicId)} style={s.action}><Text style={s.actionText}>{item.status === "PUBLISHED" ? "Xem tin" : "Xem trước"}</Text></Pressable>
          {canEdit ? <Pressable accessibilityRole="button" accessibilityLabel={`Sửa tin ${item.title}`} onPress={() => onEdit(item.publicId)} style={s.action}><Text style={s.actionText}>Sửa tin</Text></Pressable> : null}
          {canPublish ? <Pressable accessibilityRole="button" accessibilityLabel={`Gửi duyệt ${item.title}`} disabled={!!workingId} onPress={() => void changeStatus(item, "publish")} style={s.action}><Text style={s.actionText}>{workingId === item.publicId ? "Đang gửi..." : "Gửi duyệt"}</Text></Pressable> : null}
          {item.status === "PUBLISHED" ? <Pressable accessibilityRole="button" accessibilityLabel={`Chia sẻ ${item.title}`} onPress={() => void Share.share({ message: `${item.title}\n${webOrigin}/listing/${item.publicId}` }).catch(() => undefined)} style={s.action}><Text style={s.actionText}>Chia sẻ</Text></Pressable> : null}
          {canEdit ? <Pressable accessibilityRole="button" accessibilityLabel={`Xóa tin ${item.title}`} disabled={!!workingId} onPress={() => confirmRemove(item)} style={[s.action, s.remove]}><Text style={[s.actionText, s.removeText]}>Xóa / gỡ tin</Text></Pressable> : null}
        </View>
        {statsId === item.publicId && <ListingStatistics key={item.publicId} id={item.publicId} token={token} />}
      </View>;
    }) : <View style={s.empty}><Text style={s.emptyTitle}>{items.length ? "Không có tin phù hợp" : "Bạn chưa có tin đăng"}</Text><Text style={s.subtitle}>{items.length ? "Thử chọn bộ lọc khác hoặc xóa từ khóa tìm kiếm." : "Đăng tin đầu tiên để người mua tìm thấy xe của bạn."}</Text></View>}
  </ScrollView>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#fff9f6" }, content: { padding: 18, paddingBottom: 34 },
  title: { color: "#24133d", fontSize: 27, fontWeight: "900" }, subtitle: { color: "#756b80", fontSize: 13, lineHeight: 20, marginTop: 5, marginBottom: 14 },
  filters: { marginTop: 16, marginBottom: 12 }, filterContent: { gap: 8 }, filter: { paddingHorizontal: 13, paddingVertical: 9, borderRadius: 18, borderWidth: 1, borderColor: "#ddd0ed", backgroundColor: "white" }, filterActive: { backgroundColor: colors.purple, borderColor: colors.purple }, filterText: { color: colors.purple, fontSize: 13, fontWeight: "700" }, filterTextActive: { color: "white" },
  search: { borderWidth: 1, borderColor: "#ded7e7", backgroundColor: "white", borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, color: "#24133d", marginBottom: 14 }, loading: { marginTop: 28 },
  card: { backgroundColor: "white", borderWidth: 1, borderColor: "#eee7f7", borderRadius: 19, overflow: "hidden", marginBottom: 16 }, image: { width: "100%", height: 190, backgroundColor: "#f8f5ff" }, placeholder: { alignItems: "center", justifyContent: "center" }, placeholderText: { color: "#8c829b", fontWeight: "700" }, body: { paddingHorizontal: 15, paddingTop: 13, paddingBottom: 8 }, status: { alignSelf: "flex-start", color: colors.purple, backgroundColor: "#f3e8ff", fontWeight: "800", fontSize: 12, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, marginBottom: 9 }, name: { color: "#24133d", fontSize: 17, fontWeight: "800" }, price: { color: colors.purple, fontSize: 19, fontWeight: "900", marginTop: 6 }, meta: { color: "#756b80", fontSize: 13, marginTop: 6, lineHeight: 19 }, moderation: { color: "#9a3412", backgroundColor: "#fff7ed", borderRadius: 9, padding: 9, marginTop: 10 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8, padding: 13, paddingTop: 8 }, action: { borderColor: "#c4b5fd", borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, minHeight: 40, justifyContent: "center" }, actionText: { color: colors.purple, fontSize: 13, fontWeight: "800" }, remove: { borderColor: "#fecaca" }, removeText: { color: "#b91c1c" },
  empty: { padding: 24, alignItems: "center", backgroundColor: "white", borderRadius: 18, borderWidth: 1, borderColor: "#eee7f7" }, emptyTitle: { color: "#24133d", fontSize: 17, fontWeight: "800" },
});
