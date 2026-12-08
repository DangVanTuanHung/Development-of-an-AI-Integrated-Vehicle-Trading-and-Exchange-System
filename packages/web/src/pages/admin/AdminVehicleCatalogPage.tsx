import { useCallback, useEffect, useRef, useState } from "react";
import { filterVehicleCatalog, vehicleCatalogSlug } from "../../../../shared-code/src/utils/vehicleCatalog";
import { apiClient } from "@ebike/shared-code/api";

type Kind = "categories" | "brands" | "models";
type Entry = { id: number; name: string; slug: string; active: boolean; brand_id?: number; category_id?: number };
type Form = { id?: number; name: string; slug: string; active: boolean; brandId: string; categoryId: string };
const empty: Form = { name: "", slug: "", active: true, brandId: "", categoryId: "" };
const kinds: [Kind, string][] = [["categories", "Loại phương tiện"], ["brands", "Hãng xe"], ["models", "Dòng xe"]];

export default function AdminVehicleCatalogPage() {
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState("");
  const [kind, setKind] = useState<Kind>("categories");
  const [rows, setRows] = useState<Entry[]>([]);
  const [brands, setBrands] = useState<Entry[]>([]);
  const [categories, setCategories] = useState<Entry[]>([]);
  const [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const version = useRef(0);
  const locked = useRef(false);
  const mounted = useRef(false);
  const load = useCallback(async () => {
    const captured = ++version.current;
    setLoading(true); setError("");
    try {
      const [r, b, c] = await Promise.all([
        apiClient.get<Entry[]>("/admin/vehicle-catalog/" + kind),
        apiClient.get<Entry[]>("/admin/vehicle-catalog/brands"),
        apiClient.get<Entry[]>("/admin/vehicle-catalog/categories"),
      ]);
      if (mounted.current && captured === version.current) { setRows(r.data); setBrands(b.data); setCategories(c.data); }
    } catch (cause: any) {
      if (mounted.current && captured === version.current) setError(cause?.response?.data?.message || "Không tải được danh mục.");
    } finally { if (mounted.current && captured === version.current) setLoading(false); }
  }, [kind]);
  useEffect(() => {
    mounted.current = true; setForm(null); setRows([]); setSuccess(""); void load();
    return () => { mounted.current = false; version.current++; };
  }, [load]);
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form || locked.current) return;
    if (!form.name.trim() || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug)
      || kind === "models" && (!form.brandId || !form.categoryId)) {
      setError("Nhập tên, mã hợp lệ và chọn hãng, loại xe cho dòng xe."); return;
    }
    locked.current = true; setBusy(true); setError(""); setSuccess("");
    try {
      await apiClient.post("/admin/vehicle-catalog/" + kind, { ...form, name: form.name.trim(),
        brandId: kind === "models" ? Number(form.brandId) : null, categoryId: kind === "models" ? Number(form.categoryId) : null });
      if (mounted.current) { setForm(null); setSuccess("Đã lưu danh mục phương tiện."); await load(); }
    } catch (cause: any) { if (mounted.current) setError(cause?.response?.data?.message || "Không thể lưu danh mục."); }
    finally { locked.current = false; if (mounted.current) setBusy(false); }
  };
  const visible = filterVehicleCatalog(rows, keyword, status);
  const cls = "rounded-xl border bg-white px-4 py-2 text-sm";
  return <div className="space-y-5">
    <h2 className="text-2xl font-bold">Danh mục phương tiện</h2>
    <p className="text-sm text-slate-500">Quản lý loại xe, hãng và dòng xe. Ngừng sử dụng để giữ liên kết với tin đăng cũ.</p>
    <div className="flex flex-wrap gap-2">
      {kinds.map(([key, label]) => <button type="button" key={key} disabled={busy} onClick={() => setKind(key)}
        aria-pressed={kind === key} className={cls}>{label}</button>)}
      <button type="button" disabled={busy || loading} onClick={() => { setForm({ ...empty }); setError(""); setSuccess(""); }} className={cls}>Thêm mới</button>
      <button type="button" disabled={busy || loading} onClick={() => void load()} className={cls}>Tải lại</button>
    </div>
    {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">{error}</p>}
    {success && <p role="status" className="rounded-xl bg-emerald-50 p-4 text-emerald-700">{success}</p>}
    <div className="flex flex-wrap gap-3">
      <input aria-label="Tìm tên hoặc mã danh mục" className={cls} value={keyword} onChange={event => setKeyword(event.target.value)} placeholder="Tìm tên hoặc mã" maxLength={120} />
      <select aria-label="Trạng thái danh mục" className={cls} value={status} onChange={event => setStatus(event.target.value)}>
        <option value="">Tất cả trạng thái</option><option value="active">Đang sử dụng</option><option value="inactive">Ngừng sử dụng</option>
      </select>
      <span role="status">{visible.length}/{rows.length} mục</span>
    </div>
    {form && <form onSubmit={save} className="space-y-3 rounded-2xl border bg-white p-5">
      <h3 className="font-bold">{form.id ? "Chỉnh sửa" : "Thêm danh mục"}</h3>
      <fieldset disabled={busy} className="space-y-3">
        <label className="block text-sm">Tên<input required maxLength={120} className={cls + " mt-1 block w-full"} value={form.name} onChange={event => setForm({ ...form, name: event.target.value, slug: !form.id && (!form.slug || form.slug === vehicleCatalogSlug(form.name)) ? vehicleCatalogSlug(event.target.value) : form.slug })} /></label>
        <label className="block text-sm">Mã (chữ thường, số và dấu gạch ngang)<input required maxLength={140} pattern="[a-z0-9]+(-[a-z0-9]+)*" className={cls + " mt-1 block w-full"} value={form.slug} onChange={event => setForm({ ...form, slug: event.target.value })} /></label>
        {kind === "models" && <>
          {([["brandId", "Hãng", brands], ["categoryId", "Loại xe", categories]] as const).map(([key, label, entries]) => <label key={key} className="block text-sm">{label}
            <select required className={cls + " mt-1 block w-full"} value={form[key]} onChange={event => setForm({ ...form, [key]: event.target.value })}>
              <option value="">Chọn...</option>
              {entries.filter(row => row.active || String(row.id) === form[key]).map(row => <option key={row.id} value={row.id}>{row.name}{row.active ? "" : " (ngừng sử dụng)"}</option>)}
            </select>
          </label>)}
        </>}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.active} onChange={event => setForm({ ...form, active: event.target.checked })} />Đang sử dụng</label>
        <div className="flex gap-2"><button type="submit" className={cls}>{busy ? "Đang lưu..." : "Lưu"}</button><button type="button" onClick={() => setForm(null)} className={cls}>Hủy</button></div>
      </fieldset>
    </form>}
    {loading ? <p role="status">Đang tải...</p> : <div className="grid gap-3 sm:grid-cols-2">{visible.map(row => <article key={row.id} className="flex items-center justify-between gap-3 rounded-xl border bg-white p-4">
      <div><b>{row.name}</b>{kind === "models" && <p className="text-sm text-slate-600">{brands.find(item => item.id === row.brand_id)?.name || "Hãng chưa xác định"} · {categories.find(item => item.id === row.category_id)?.name || "Loại chưa xác định"}</p>}<p className="text-xs text-slate-500">{row.slug} · {row.active ? "Đang sử dụng" : "Ngừng sử dụng"}</p></div>
      <button type="button" disabled={busy} className={cls} onClick={() => { setError(""); setSuccess(""); setForm({ id: row.id, name: row.name, slug: row.slug, active: row.active, brandId: String(row.brand_id || ""), categoryId: String(row.category_id || "") }); }}>Sửa</button>
    </article>)}</div>}
    {!loading && !visible.length && !error && <p>Không có mục phù hợp với bộ lọc.</p>}
  </div>;
}
