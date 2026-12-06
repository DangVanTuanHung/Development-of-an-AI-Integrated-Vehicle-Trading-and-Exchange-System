import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { request } from "./api";
import { Action, ErrorNotice, colors, errorMessage, ui } from "./ui";

type Scope = "admin" | "manager";
type Metrics = Record<string, number>;
export default function StaffHomeScreen({ token, scope, onOpen }: { token: string; scope: Scope; onOpen: (path: string) => void }) {
  const [accounts, setAccounts] = useState<Metrics>({});
  const [marketplace, setMarketplace] = useState<Metrics>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const [market, admin] = await Promise.all([
        request<Metrics>("/manager/marketplace/overview", token),
        scope === "admin" ? request<Metrics>("/admin/overview", token) : Promise.resolve({}),
      ]);
      setMarketplace(market); setAccounts(admin); setError("");
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setLoading(false); setRefreshing(false); }
  }, [token, scope]);
  useEffect(() => { void load(); }, [load]);
  const base = `/${scope}`;
  const stats = [
    ["Tin chờ duyệt", marketplace.pendingListings, `${base}/listings`],
    ["Tin đang hiển thị", marketplace.activeListings, `${base}/listings`],
    ["Báo cáo mở", marketplace.openReports, `${base}/reports`],
    ["Giao dịch đang xử lý", marketplace.activeTransactions, `${base}/transactions`],
    ...(scope === "admin" ? [["Tổng tài khoản", accounts.totalAccounts, "/admin/accounts"], ["Tài khoản khóa", accounts.lockedAccounts, "/admin/accounts"]] as [string, number | undefined, string][] : []),
  ] as [string, number | undefined, string][];
  return <ScrollView contentContainerStyle={s.page} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />}>
    <Text style={ui.title}>{scope === "admin" ? "Quản trị hệ thống" : "Quản lý vận hành"}</Text>
    <Text style={ui.muted}>Tổng quan và thao tác quản lý trên điện thoại.</Text><ErrorNotice text={error} />
    {loading ? <ActivityIndicator color={colors.purple} /> : <View style={s.stats}>{stats.map(([label, amount, path]) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} onPress={() => onOpen(path)} style={s.stat}><Text style={s.number}>{amount ?? 0}</Text><Text style={s.label}>{label}</Text></Pressable>)}</View>}
    <Text style={s.heading}>Chức năng</Text>
    <Action title="Kiểm duyệt tin" onPress={() => onOpen(`${base}/listings`)} />
    <Action title="Báo cáo tin đăng" secondary onPress={() => onOpen(`${base}/reports`)} />
    <Action title="Giao dịch" secondary onPress={() => onOpen(`${base}/transactions`)} />
    <Action title="Hỗ trợ khách hàng" secondary onPress={() => onOpen(`${base}/support`)} />
    {scope === "admin" ? <><Action title="Tài khoản & quyền" secondary onPress={() => onOpen("/admin/accounts")} /><Action title="Danh mục phương tiện" secondary onPress={() => onOpen("/admin/catalog")} /></> : <Action title="Tin bán xe của tôi" secondary onPress={() => onOpen("/manager/products")} />}
  </ScrollView>;
}
const s = StyleSheet.create({ page: { padding: 18, paddingBottom: 40 }, stats: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginVertical: 12 }, stat: { width: "47%", minHeight: 100, borderRadius: 16, padding: 15, borderWidth: 1, borderColor: "#e9ddf5", backgroundColor: "white" }, number: { color: colors.purple, fontSize: 27, fontWeight: "900" }, label: { color: "#51465e", marginTop: 6, fontSize: 13 }, heading: { color: "#24133d", fontSize: 18, fontWeight: "800", marginTop: 12, marginBottom: 6 } });
