import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { filterVehicleCatalog } from "../../shared-code/src/utils/vehicleCatalog";
import { request } from "./api";
import { Action, Choices, ErrorNotice, Input, colors, errorMessage, ui } from "./ui";

type Kind = "categories" | "brands" | "models";
type Entry = { id: number; name: string; slug: string; active: boolean; brand_id?: number; category_id?: number };
type Form = { id?: number; name: string; slug: string; active: boolean; brandId: string; categoryId: string };
const empty = (): Form => ({ name: "", slug: "", active: true, brandId: "", categoryId: "" });
const kinds: { value: Kind; label: string }[] = [{ value: "categories", label: "Loại xe" }, { value: "brands", label: "Hãng" }, { value: "models", label: "Dòng xe" }];
const slugify = (name: string) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export default function AdminCatalogScreen({ token }: { token: string }) {
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState("");
  const [brandFilter, setBrandFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [kind, setKind] = useState<Kind>("categories");
  const [rows, setRows] = useState<Entry[]>([]);
  const [brands, setBrands] = useState<Entry[]>([]);
  const [categories, setCategories] = useState<Entry[]>([]);
  const [form, setForm] = useState<Form | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const version = useRef(0);
  const saveLock = useRef(false);
  const mounted = useRef(false);
  const load = useCallback(async (manual = false) => {
    const captured = ++version.current;
    if (manual) setRefreshing(true);
    try {
      const [items, brandRows, categoryRows] = await Promise.all([
        request<Entry[]>(`/admin/vehicle-catalog/${kind}`, token), request<Entry[]>("/admin/vehicle-catalog/brands", token), request<Entry[]>("/admin/vehicle-catalog/categories", token),
      ]);
      if (mounted.current && captured === version.current) { setRows(items); setBrands(brandRows); setCategories(categoryRows); setError(""); }
    } catch (cause) { if (mounted.current && captured === version.current) setError(errorMessage(cause)); }
    finally { if (mounted.current && captured === version.current) { setLoading(false); setRefreshing(false); } }
  }, [kind, token]);
  useEffect(() => {
    mounted.current = true; setLoading(true); setForm(null); setRows([]); void load();
    return () => { mounted.current = false; version.current++; };
  }, [load]);
  const save = async () => {
    if (!form || saveLock.current) return;
    if (!form.name.trim() || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug) || kind === "models" && (!form.brandId || !form.categoryId)) {
      setError("Nhập tên, mã hợp lệ và chọn hãng/loại xe cho dòng xe."); return;
    }
    if (kind === "models" && form.active && (!brands.find(item => String(item.id) === form.brandId)?.active || !categories.find(item => String(item.id) === form.categoryId)?.active)) {
      setError("Muốn kích hoạt dòng xe, hãy kích hoạt hãng và loại xe trước."); return;
    }
    const captured = version.current;
    saveLock.current = true; setBusy(true); setError("");
    try {
      await request(`/admin/vehicle-catalog/${kind}`, token, { body: { id: form.id ?? null, name: form.name.trim(), slug: form.slug, active: form.active,
        brandId: kind === "models" ? Number(form.brandId) : null, categoryId: kind === "models" ? Number(form.categoryId) : null } });
      if (mounted.current && captured === version.current) { setForm(null); await load(); }
    } catch (cause) { if (mounted.current && captured === version.current) setError(errorMessage(cause)); } finally { saveLock.current = false; if (mounted.current) setBusy(false); }
  };
  const visible = filterVehicleCatalog(rows, keyword, status, kind === "models" ? brandFilter : "", kind === "models" ? categoryFilter : "");
  return <ScrollView contentContainerStyle={s.page} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />} keyboardShouldPersistTaps="handled">
    <Text style={ui.title}>Danh mục phương tiện</Text><Text style={ui.muted}>Quản lý loại xe, hãng và dòng xe dùng chung với web.</Text>
    <Choices value={kind} options={kinds} onChange={value => { if (!saveLock.current) setKind(value as Kind); }} />
    <Input label="Tìm tên hoặc mã danh mục" value={keyword} onChangeText={setKeyword} maxLength={120} />
    <Choices label="Trạng thái danh mục" value={status} onChange={setStatus} options={[{ value: "", label: "Tất cả" }, { value: "active", label: "Đang dùng" }, { value: "inactive", label: "Đã ngừng" }]} />
    {kind === "models" ? <><Choices label="Lọc theo hãng" value={brandFilter} onChange={setBrandFilter} options={[{ value: "", label: "Tất cả hãng" }, ...brands.map(item => ({ value: String(item.id), label: item.name }))]} />
      <Choices label="Lọc theo loại xe" value={categoryFilter} onChange={setCategoryFilter} options={[{ value: "", label: "Tất cả loại" }, ...categories.map(item => ({ value: String(item.id), label: item.name }))]} /></> : null}
    {!loading ? <Text style={ui.muted}>{visible.length}/{rows.length} mục</Text> : null}
    <ErrorNotice text={error} />
    <Action title={form ? "Đóng biểu mẫu" : "+ Thêm mục"} secondary disabled={busy || loading} onPress={() => setForm(form ? null : empty())} />
    {form ? <View style={s.card}>
      <Text style={s.name}>{form.id ? "Sửa danh mục" : "Thêm danh mục"}</Text>
      <Input editable={!busy} label="Tên" value={form.name} onChangeText={name => setForm({ ...form, name, slug: form.id || form.slug && form.slug !== slugify(form.name) ? form.slug : slugify(name) })} maxLength={120} />
      <Input editable={!busy} label="Mã (slug)" value={form.slug} onChangeText={slug => setForm({ ...form, slug })} autoCapitalize="none" maxLength={140} />
      {kind === "models" ? <><Choices label="Hãng" value={form.brandId} options={brands.filter(item => item.active || String(item.id) === form.brandId).map(item => ({ value: String(item.id), label: item.name + (item.active ? "" : " (ngừng sử dụng)") }))} onChange={brandId => { if (!saveLock.current) setForm({ ...form, brandId }); }} /><Choices label="Loại xe" value={form.categoryId} options={categories.filter(item => item.active || String(item.id) === form.categoryId).map(item => ({ value: String(item.id), label: item.name + (item.active ? "" : " (ngừng sử dụng)") }))} onChange={categoryId => { if (!saveLock.current) setForm({ ...form, categoryId }); }} /></> : null}
      <View style={s.switch}><Switch disabled={busy} value={form.active} onValueChange={active => setForm({ ...form, active })} /><Text style={ui.text}>Đang sử dụng</Text></View>
      <Action title={busy ? "Đang lưu..." : "Lưu danh mục"} disabled={busy} onPress={() => void save()} />
    </View> : null}
    {loading ? <ActivityIndicator color={colors.purple} /> : visible.map(item => <View key={item.id} style={s.card}>
      <Text style={s.name}>{item.name}</Text><Text style={ui.muted}>{item.slug} · {item.active ? "Đang dùng" : "Đã ngừng"}</Text>
      {kind === "models" ? <Text style={ui.muted}>{brands.find(brand => brand.id === item.brand_id)?.name || ""} · {categories.find(category => category.id === item.category_id)?.name || ""}</Text> : null}
      <Action title={`Sửa ${item.name}`} secondary disabled={busy} onPress={() => setForm({ id: item.id, name: item.name, slug: item.slug, active: item.active, brandId: item.brand_id ? String(item.brand_id) : "", categoryId: item.category_id ? String(item.category_id) : "" })} />
    </View>)}
    {!loading && !visible.length ? <Text style={ui.muted}>Không có mục phù hợp với bộ lọc.</Text> : null}
  </ScrollView>;
}
const s = StyleSheet.create({ page: { padding: 18, paddingBottom: 40 }, card: { backgroundColor: "white", borderWidth: 1, borderColor: "#e9ddf5", borderRadius: 16, padding: 15, marginBottom: 12 }, name: { color: "#24133d", fontSize: 17, fontWeight: "800" }, switch: { flexDirection: "row", alignItems: "center", gap: 10, marginVertical: 10 } });
