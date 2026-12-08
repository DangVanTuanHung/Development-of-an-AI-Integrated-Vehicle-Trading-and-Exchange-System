import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { request } from "./api";
import { Action, Choices, ErrorNotice, Input, colors, errorMessage, ui } from "./ui";

type Account = { id: number; name: string; username: string; email: string; role: string; roles: string[]; status: string; verified: boolean };
type Role = { role: string; title: string; description: string; permissions: string[] };
type Audit = { id: number; actor: string; action: string; target: string; createdAt: string };
const roleOptions = [{ value: "CUSTOMER", label: "Người dùng" }, { value: "MANAGER", label: "Manager" }, { value: "ADMIN", label: "Admin" }];
const statusNames: Record<string, string> = { ACTIVE: "Hoạt động", LOCKED: "Đã khóa", INACTIVE: "Ngừng hoạt động" };

export default function AdminAccountsScreen({ token, ownId }: { token: string; ownId?: number }) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [logs, setLogs] = useState<Audit[]>([]);
  const [tab, setTab] = useState("accounts");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: "", username: "", email: "", password: "", role: "MANAGER" });
  const [change, setChange] = useState<{ id: number; role: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const [items, permissions, audit] = await Promise.all([
        request<Account[]>("/admin/accounts", token), request<Role[]>("/admin/roles", token), request<Audit[]>("/admin/audit-logs", token),
      ]);
      setAccounts(items); setRoles(permissions); setLogs(audit); setError("");
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setLoading(false); setRefreshing(false); }
  }, [token]);
  useEffect(() => { void load(); }, [load]);

  const create = async () => {
    if (!form.name.trim() || !form.username.trim() || !form.email.includes("@") || form.password.length < 8) { setError("Nhập đủ họ tên, tên đăng nhập, email và mật khẩu ít nhất 8 ký tự."); return; }
    setBusy(true); setError("");
    try {
      await request("/admin/accounts", token, { body: { ...form, name: form.name.trim(), username: form.username.trim(), email: form.email.trim(), status: "ACTIVE", verified: false } });
      setCreating(false); setForm({ name: "", username: "", email: "", password: "", role: "MANAGER" }); await load();
    } catch (cause) { setError(errorMessage(cause)); } finally { setBusy(false); }
  };
  const update = async (id: number, kind: "role" | "status", value: string) => {
    setBusy(true); setError("");
    try { await request(`/admin/accounts/${id}/${kind}`, token, { method: "PATCH", body: { [kind]: value } }); setChange(null); await load(); }
    catch (cause) { setError(errorMessage(cause)); } finally { setBusy(false); }
  };
  const confirmStatus = (item: Account, next: string) => Alert.alert("Cập nhật tài khoản", `${item.username}: ${statusNames[next]}. Lịch sử tin và giao dịch được giữ lại.`, [
    { text: "Hủy", style: "cancel" }, { text: "Xác nhận", onPress: () => { void update(item.id, "status", next); } },
  ]);
  const remove = (item: Account) => Alert.alert("Xóa tài khoản?", `Chỉ xóa ${item.username} nếu tài khoản không còn dữ liệu liên quan.`, [
    { text: "Hủy", style: "cancel" }, { text: "Xóa", style: "destructive", onPress: () => { void (async () => { setBusy(true); try { await request(`/admin/accounts/${item.id}`, token, { method: "DELETE" }); await load(); } catch (cause) { setError(errorMessage(cause)); } finally { setBusy(false); } })(); } },
  ]);
  const visible = accounts.filter(item => (!filter || item.roles.includes(filter)) &&
    `${item.name} ${item.username} ${item.email}`.toLocaleLowerCase("vi").includes(query.toLocaleLowerCase("vi")));

  return <ScrollView contentContainerStyle={s.page} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />} keyboardShouldPersistTaps="handled">
    <Text style={ui.title}>Tài khoản & quyền</Text><Text style={ui.muted}>Quản lý người dùng và xem nhật ký hệ thống.</Text>
    <Choices value={tab} options={[{ value: "accounts", label: "Tài khoản" }, { value: "roles", label: "Vai trò" }, { value: "audit", label: "Nhật ký" }]} onChange={setTab} />
    <ErrorNotice text={error} />{loading ? <ActivityIndicator color={colors.purple} /> : tab === "accounts" ? <>
      <Action title={creating ? "Đóng form tạo" : "+ Tạo tài khoản"} secondary onPress={() => setCreating(!creating)} />
      {creating ? <View style={s.card}>
        <Input label="Họ tên" value={form.name} onChangeText={name => setForm({ ...form, name })} />
        <Input label="Tên đăng nhập" value={form.username} onChangeText={username => setForm({ ...form, username })} autoCapitalize="none" />
        <Input label="Email" value={form.email} onChangeText={email => setForm({ ...form, email })} keyboardType="email-address" autoCapitalize="none" />
        <Input label="Mật khẩu ban đầu" value={form.password} onChangeText={password => setForm({ ...form, password })} secureTextEntry />
        <Choices label="Vai trò" value={form.role} options={roleOptions} onChange={role => setForm({ ...form, role })} />
        <Action title={busy ? "Đang tạo..." : "Tạo tài khoản"} disabled={busy} onPress={() => void create()} />
      </View> : null}
      <TextInput accessibilityLabel="Tìm tài khoản" value={query} onChangeText={setQuery} placeholder="Tên, email, tên đăng nhập" style={s.search} />
      <Choices label="Lọc vai trò" value={filter} options={[{ value: "", label: "Tất cả" }, ...roleOptions]} onChange={setFilter} />
      {visible.map(item => <View key={item.id} style={s.card}>
        <Text style={s.name}>{item.name}</Text><Text style={ui.muted}>@{item.username} · {item.email}</Text>
        <Text style={s.badge}>{item.roles.join(", ")} · {statusNames[item.status] || item.status}</Text>
        {item.id === ownId ? <Text style={ui.muted}>Tài khoản đang sử dụng</Text> : <>
          <View style={ui.wrap}><Action title="Đổi vai trò" secondary onPress={() => setChange({ id: item.id, role: item.role })} /><Action title={item.status === "ACTIVE" ? "Khóa" : "Kích hoạt"} secondary disabled={busy} onPress={() => confirmStatus(item, item.status === "ACTIVE" ? "LOCKED" : "ACTIVE")} />
            {item.status !== "INACTIVE" ? <Action title="Ngừng hoạt động" secondary disabled={busy} onPress={() => confirmStatus(item, "INACTIVE")} /> : null}<Action title="Xóa" secondary disabled={busy} onPress={() => remove(item)} /></View>
          {change?.id === item.id ? <View style={s.editor}><Choices label="Vai trò mới" value={change.role} options={roleOptions} onChange={role => setChange({ ...change, role })} /><Action title="Hủy" secondary onPress={() => setChange(null)} /><Action title="Lưu vai trò" disabled={busy} onPress={() => void update(item.id, "role", change.role)} /></View> : null}
        </>}
      </View>)}{!visible.length ? <Text style={s.empty}>Không có tài khoản phù hợp.</Text> : null}
    </> : tab === "roles" ? roles.map(item => <View key={item.role} style={s.card}><Text style={s.name}>{item.title || item.role}</Text><Text style={ui.muted}>{item.description}</Text><Text style={ui.text}>{item.permissions.join(" · ")}</Text></View>)
      : logs.map(item => <View key={item.id} style={s.card}><Text style={s.name}>{item.actor} · {item.action}</Text><Text style={ui.text}>{item.target}</Text><Text style={ui.muted}>{new Date(item.createdAt).toLocaleString("vi-VN")}</Text></View>)}
  </ScrollView>;
}

const s = StyleSheet.create({ page: { padding: 18, paddingBottom: 40 }, card: { backgroundColor: "white", borderWidth: 1, borderColor: "#e9ddf5", borderRadius: 16, padding: 15, marginBottom: 12 }, name: { color: "#24133d", fontSize: 17, fontWeight: "800", marginBottom: 5 }, badge: { color: colors.purple, fontWeight: "700", marginBottom: 9 }, search: { backgroundColor: "white", borderWidth: 1, borderColor: "#ddd0ed", borderRadius: 13, padding: 12, marginVertical: 11 }, editor: { borderTopWidth: 1, borderColor: "#e9ddf5", paddingTop: 12, marginTop: 12 }, empty: { color: "#756b80", textAlign: "center", padding: 24 } });
