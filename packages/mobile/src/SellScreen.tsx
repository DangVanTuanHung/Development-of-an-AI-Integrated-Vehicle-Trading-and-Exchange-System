import { useEffect, useRef, useState } from "react";
import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system/legacy";
import { Alert, Image, Switch, Text, View } from "react-native";
import { Category, Listing, mediaUrl, request, uploadForm } from "./api";
import { Action, Choices, ErrorNotice, Input, Loading, Screen, errorMessage, ui } from "./ui";
import { prepareListingMedia } from "./listingMedia";
import { applyListingVision } from "@ebike/shared-code/listing-vision";

const initial = { categoryId: "", brandId: "", modelId: "", title: "", description: "", listingType: "SALE", condition: "USED", price: "", province: "", district: "", manufactureYear: "", registrationYear: "", mileageKm: "", exteriorColor: "", fuelType: "", transmission: "", engineCapacityCc: "", rangeKm: "", seats: "", ownersCount: "", origin: "", negotiable: true, exchangeAllowed: false };
type Form = typeof initial;
type CatalogItem = { id: number; name: string; categoryId?: number; brandId?: number };
const numericFields = ["categoryId", "brandId", "modelId", "price", "manufactureYear", "registrationYear", "mileageKm", "engineCapacityCc", "rangeKm", "seats", "ownersCount"] as const;
export default function SellScreen({ token, editId, userId, onDone }: { token: string; editId?: string; userId?: number; onDone: () => void }) {
  const [form, setForm] = useState<Form>({ ...initial }); const [categories, setCategories] = useState<Category[]>([]); const [brands, setBrands] = useState<CatalogItem[]>([]); const [models, setModels] = useState<CatalogItem[]>([]);
  const [images, setImages] = useState<ImagePicker.ImagePickerAsset[]>([]); const [existing, setExisting] = useState<string[]>([]); const [savedId, setSavedId] = useState(editId || ""); const uploaded = useRef(new Set<string>());
  const [busy, setBusy] = useState(false); const [progress, setProgress] = useState(""); const [error, setError] = useState(""); const [confirmed, setConfirmed] = useState(false); const [loading, setLoading] = useState(true); const locked = useRef(false);
  const [aiError, setAiError] = useState(""); const [reload, setReload] = useState(0); const [restored, setRestored] = useState(false);
  const finished = useRef(false); const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const draftFile = !editId && userId && FileSystem.documentDirectory ? FileSystem.documentDirectory + "listing-draft-" + userId + ".json" : null;
  useEffect(() => { let active = true; setRestored(false); if (!draftFile) { setRestored(true); return; } void FileSystem.readAsStringAsync(draftFile).then(raw => { if (!active) return; const saved = JSON.parse(raw); if (saved.form) setForm({ ...initial, ...saved.form }); if (Array.isArray(saved.images)) setImages(saved.images); if (saved.savedId) setSavedId(saved.savedId); uploaded.current = new Set(saved.uploaded || []); setProgress("Đã khôi phục nội dung đang soạn trên điện thoại."); }).catch(() => undefined).finally(() => { if (active) setRestored(true); }); return () => { active = false; }; }, [draftFile]);
  useEffect(() => { if (!restored || !draftFile || finished.current) return; const timer = setTimeout(() => { if (finished.current) return; void FileSystem.writeAsStringAsync(draftFile, JSON.stringify({ form, images, savedId, uploaded: [...uploaded.current] })).catch(() => undefined); }, 600); return () => clearTimeout(timer); }, [restored, draftFile, form, images, savedId, progress]);
  const update = <K extends keyof Form>(key: K, value: Form[K]) => setForm(current => ({ ...current, [key]: value }));
  useEffect(() => { let active = true; setLoading(true); setError(""); void Promise.all([request<Category[]>("/marketplace/categories", token), request<CatalogItem[]>("/marketplace/brands", token), request<CatalogItem[]>("/marketplace/models", token), editId ? request<Listing>(`/marketplace/listings/${editId}`, token) : Promise.resolve(null)]).then(([kinds, makes, variants, listing]) => { if (!active) return; setCategories(kinds); setBrands(makes); setModels(variants); if (listing) { const values = { ...initial }; for (const key of Object.keys(initial) as (keyof Form)[]) { const value = listing[key as keyof Listing]; Object.assign(values, { [key]: typeof initial[key] === "boolean" ? Boolean(value) : value == null ? "" : String(value) }); } setForm(values); setExisting(listing.images || []); } }).catch(cause => { if (active) setError(errorMessage(cause)); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, [editId, token, reload]);
  const pick = async (camera: boolean) => {
    try {
      if (locked.current) return; locked.current = true; setBusy(true);
      setError("");
      if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new Error("Cho phép dùng camera để chụp ảnh xe.");
      const result = camera ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: .8 }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images", "videos"], allowsMultipleSelection: true, selectionLimit: Math.max(1, 12 - existing.length - images.length), quality: .8 });
      if (result.canceled) return;
      setProgress("Đang chuẩn hóa ảnh để gửi lên máy chủ...");
      const prepared: ImagePicker.ImagePickerAsset[] = [];
      for (const asset of result.assets) prepared.push(await prepareListingMedia(asset));
      const next = [...images, ...prepared].slice(0, 12 - existing.length);
      if (next.some(item => (item.fileSize || 0) > 10 * 1024 * 1024)) throw new Error("Mỗi tệp tối đa 10 MB. Hãy chọn tệp nhỏ hơn.");
      if (next.reduce((sum, item) => sum + (item.fileSize || 0), 0) > 20 * 1024 * 1024) throw new Error("Tổng dung lượng tối đa 20 MB.");
      setImages(next);
      setProgress("Ảnh đã sẵn sàng. Chọn Nhận diện xe bằng AI hoặc nhập thông tin bên dưới.");
    } catch (cause) { setError(errorMessage(cause)); } finally { locked.current = false; setBusy(false); }
  };
  const analyze = async () => {
    if (locked.current || !images.some(item => item.type !== "video")) return; locked.current = true; setBusy(true); setAiError(""); setProgress("AI đang nhận diện ảnh xe...");
    try {
      const body = await uploadForm(images.filter(item => item.type !== "video").slice(0, 4), "files");
      const result = await request<Record<string, unknown>>("/marketplace/advisor/analyze-media", token, { form: body, timeout: 115000 });
      setForm(current => applyListingVision(current, result, { categories, brands, models: models.map(item => ({ ...item, brandId: item.brandId ?? 0, categoryId: item.categoryId ?? 0 })) }));
      const feedback = Array.isArray(result.imageFeedback) ? result.imageFeedback.filter((value): value is string => typeof value === "string").slice(0, 2).join(" ") : "";
      const detectedModel = [result.brand, result.model, result.variant].filter(value => typeof value === "string" && value.trim()).join(" ");
      setProgress(result.visionAvailable ? `Đã nhận diện${detectedModel ? `: ${detectedModel}` : ""}. Hãy kiểm tra lại thông tin trước khi gửi. ${feedback}`.trim() : "AI chưa nhận diện được. Bạn có thể nhập thông tin bên dưới.");
    } catch (cause) { setAiError(errorMessage(cause)); setProgress("Ảnh và thông tin đã được giữ lại. Bạn có thể thử nhận diện lại hoặc tiếp tục đăng bằng thông tin tự nhập."); } finally { locked.current = false; setBusy(false); }
  };
  const save = async (publish: boolean) => {
    if (locked.current) return; setError("");
    if (![form.categoryId, form.title.trim(), form.description.trim(), form.province.trim()].every(Boolean) || !Number.isFinite(Number(form.price)) || Number(form.price) <= 0) { setError("Điền đủ loại xe, tiêu đề, giá lớn hơn 0, tỉnh thành và mô tả."); return; }
    if (publish && (!confirmed || !images.length && !existing.length)) { setError("Cần ít nhất một ảnh/video và xác nhận thông tin chính xác."); return; }
    locked.current = true; setBusy(true);
    try {
      const payload: Record<string, unknown> = { ...form }; numericFields.forEach(key => { payload[key] = form[key] ? Number(form[key]) : null; });
      setProgress("Đang lưu nội dung...");
      const created = await request<Listing>(savedId ? `/marketplace/listings/${savedId}/edit` : "/marketplace/listings", token, { body: payload }); setSavedId(created.publicId);
      for (let index = 0; index < images.length; index++) { const image = images[index]; if (uploaded.current.has(image.uri)) continue; setProgress(`Đang tải tệp ${index + 1}/${images.length}...`); await request(`/marketplace/listings/${created.publicId}/images`, token, { form: await uploadForm(image), timeout: 90000 }); uploaded.current.add(image.uri); }
      if (publish) { setProgress("Đang gửi duyệt..."); await request(`/marketplace/listings/${created.publicId}/publish`, token, { method: "POST" }); finished.current = true; if (draftFile) await FileSystem.deleteAsync(draftFile, { idempotent: true }).catch(() => undefined); Alert.alert("Đã gửi duyệt", "Tin của bạn sẽ hiển thị sau khi được kiểm duyệt."); if (alive.current) onDone(); }
      else { setProgress("Đã lưu bản nháp. Bạn có thể tiếp tục chỉnh sửa hoặc gửi duyệt."); }
    } catch (cause) { setError(errorMessage(cause)); } finally { locked.current = false; setBusy(false); }
  };
  const catalogChoices = (items: CatalogItem[]) => [{ value: "", label: "Chưa chọn" }, ...items.map(item => ({ value: String(item.id), label: item.name }))];
  return <Screen title={editId ? "Chỉnh sửa tin" : "Đăng tin bán xe"} subtitle="Thêm ảnh, kiểm tra thông tin xe và gửi kiểm duyệt.">{loading ? <Loading /> : null}<ErrorNotice text={error} /><Text style={ui.muted}>AI xem tối đa 4 ảnh đầu. Ưu tiên ảnh toàn xe, logo/tem, đồng hồ và giấy tờ đã che thông tin cá nhân.</Text><Action title="Chọn ảnh / video" secondary disabled={busy || images.length + existing.length >= 12} onPress={() => void pick(false)} /><Action title="Chụp ảnh xe" secondary disabled={busy || images.length + existing.length >= 12} onPress={() => void pick(true)} />
    {existing.map(url => <View key={url} style={ui.card}><Image source={{ uri: mediaUrl(url) }} style={ui.image} resizeMode="contain" /><Action title="Xóa tệp này" secondary disabled={busy} onPress={() => { void request(`/marketplace/listings/${savedId}/remove-image`, token, { body: { url } }).then(() => setExisting(current => current.filter(item => item !== url))).catch(cause => setError(errorMessage(cause))); }} /></View>)}
    {images.map(item => <View key={item.uri} style={ui.card}>{item.type !== "video" ? <Image source={{ uri: item.uri }} style={ui.image} resizeMode="contain" /> : <Text style={ui.text}>{item.fileName || "Video xe"}</Text>}<Action title="Bỏ tệp" secondary disabled={busy || uploaded.current.has(item.uri)} onPress={() => setImages(current => current.filter(value => value.uri !== item.uri))} /></View>)}
    <Action title="Nhận diện xe bằng AI" secondary disabled={busy || loading || !images.some(item => item.type !== "video")} onPress={() => void analyze()} /><Text style={ui.muted}>{progress}</Text><ErrorNotice text={aiError} />{error && !categories.length ? <Action title="Tải lại danh mục" secondary onPress={() => setReload(value => value + 1)} /> : null}
    <Choices label="Loại xe *" value={form.categoryId} options={categories.map(item => ({ value: String(item.id), label: item.name }))} onChange={value => setForm(current => ({ ...current, categoryId: value, modelId: "" }))} />
    <Choices label="Hãng xe" value={form.brandId} options={catalogChoices(brands)} onChange={value => setForm(current => ({ ...current, brandId: value, modelId: "" }))} /><Choices label="Dòng xe" value={form.modelId} options={catalogChoices(models.filter(item => String(item.brandId) === form.brandId && String(item.categoryId) === form.categoryId))} onChange={value => update("modelId", value)} />
    <Input label="Tiêu đề *" value={form.title} onChangeText={value => update("title", value)} maxLength={220} /><Input label="Giá bán (VND) *" value={form.price} keyboardType="numeric" onChangeText={value => update("price", value)} /><Choices label="Hình thức" value={form.listingType} options={[{ value: "SALE", label: "Bán" }, { value: "EXCHANGE", label: "Trao đổi" }, { value: "SALE_OR_EXCHANGE", label: "Bán hoặc trao đổi" }]} onChange={value => setForm(current => ({ ...current, listingType: value, exchangeAllowed: value !== "SALE" }))} /><Choices label="Tình trạng" value={form.condition} options={[{ value: "NEW", label: "Mới" }, { value: "LIKE_NEW", label: "Như mới" }, { value: "USED", label: "Đã sử dụng" }, { value: "RESTORED", label: "Đã phục hồi" }, { value: "DAMAGED", label: "Cần sửa chữa" }]} onChange={value => update("condition", value)} />
    {([["province", "Tỉnh / Thành phố *"], ["district", "Quận / Huyện"], ["description", "Mô tả *"], ["manufactureYear", "Năm sản xuất"], ["registrationYear", "Năm đăng ký"], ["mileageKm", "Số km đã đi"], ["exteriorColor", "Màu xe"], ["engineCapacityCc", "Dung tích (cc)"], ["rangeKm", "Tầm hoạt động (km)"], ["seats", "Số chỗ"], ["ownersCount", "Số đời chủ"], ["origin", "Xuất xứ"]] as const).map(([key, label]) => <Input key={key} label={label} value={form[key]} onChangeText={value => update(key, value)} keyboardType={numericFields.some(field => field === key) ? "numeric" : "default"} multiline={key === "description"} />)}
    <Choices label="Nhiên liệu" value={form.fuelType} options={[{ value: "ELECTRIC", label: "Điện" }, { value: "GASOLINE", label: "Xăng" }, { value: "DIESEL", label: "Dầu" }, { value: "HYBRID", label: "Hybrid" }]} onChange={value => update("fuelType", value)} /><Choices label="Hộp số" value={form.transmission} options={[{ value: "AUTOMATIC", label: "Tự động" }, { value: "MANUAL", label: "Số sàn" }, { value: "CVT", label: "CVT" }, { value: "SINGLE_SPEED", label: "Một cấp" }]} onChange={value => update("transmission", value)} />
    <View style={ui.wrap}><Switch value={form.negotiable} onValueChange={value => update("negotiable", value)} /><Text style={ui.text}>Có thương lượng giá</Text></View><View style={ui.wrap}><Switch value={confirmed} onValueChange={setConfirmed} /><Text style={[ui.text, { flex: 1 }]}>Tôi xác nhận thông tin và hình ảnh chính xác.</Text></View><ErrorNotice text={error} /><Action title="Lưu bản nháp" secondary disabled={busy || loading} onPress={() => void save(false)} /><Action title={busy ? "Đang xử lý..." : "Gửi tin kiểm duyệt"} disabled={busy || loading} onPress={() => void save(true)} />
  </Screen>;
}
