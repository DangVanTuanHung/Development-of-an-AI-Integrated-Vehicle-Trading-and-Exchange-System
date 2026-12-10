import { ArrowLeft, ArrowRight, Camera, Check, CheckCircle2, CircleAlert, ClipboardList, FileVideo, ImagePlus, Loader2, MapPin, Tag } from "lucide-react";
import { cloneElement, type ReactElement, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { applyListingVision } from "@ebike/shared-code/listing-vision";
import { formatMarketplacePrice, marketplaceAPI, resolveMarketplaceMediaUrl, type MarketplaceListing, type MarketplaceVisionResult } from "../services/marketplace";
import { prepareListingUpload } from "../services/listingUpload";
import "../styles/guided-post.css";

const initialForm = {
  categoryId: "", brandId: "", modelId: "", title: "", description: "", listingType: "SALE", condition: "USED",
  price: "", province: "", district: "", manufactureYear: "", registrationYear: "", mileageKm: "", exteriorColor: "",
  fuelType: "", transmission: "", engineCapacityCc: "", rangeKm: "", seats: "", ownersCount: "", origin: "",
  negotiable: true, exchangeAllowed: false,
};
type Form = typeof initialForm;
type Catalog = Awaited<ReturnType<typeof loadCatalog>>;
type Draft = { id: string; fingerprint: string; uploaded: Set<File> };

const numberKeys = ["brandId", "modelId", "manufactureYear", "registrationYear", "mileageKm", "engineCapacityCc", "rangeKm", "seats", "ownersCount"] as const;
const steps = ["Hình ảnh", "Thông tin xe", "Gửi kiểm duyệt"];
const conditions = [["NEW", "Mới"], ["LIKE_NEW", "Như mới"], ["USED", "Đã sử dụng"], ["RESTORED", "Đã phục hồi"], ["DAMAGED", "Cần sửa chữa"]];
const listingTypes = [["SALE", "Bán"], ["EXCHANGE", "Trao đổi"], ["SALE_OR_EXCHANGE", "Bán hoặc trao đổi"]];
const fuels = [["GASOLINE", "Xăng"], ["DIESEL", "Dầu"], ["ELECTRIC", "Điện"], ["HYBRID", "Hybrid"], ["OTHER", "Khác"]];
const transmissions = [["AUTOMATIC", "Tự động"], ["MANUAL", "Số sàn"], ["CVT", "CVT"], ["SINGLE_SPEED", "Một cấp"], ["OTHER", "Khác"]];

async function loadCatalog() {
  const [categories, brands, models] = await Promise.all([marketplaceAPI.categories(), marketplaceAPI.brands(), marketplaceAPI.models()]);
  return { categories, brands, models };
}

function listingForm(item: MarketplaceListing): Form {
  const result = { ...initialForm };
  for (const key of Object.keys(result) as (keyof Form)[]) {
    const value = item[key as keyof MarketplaceListing];
    Object.assign(result, { [key]: typeof result[key] === "boolean" ? Boolean(value) : value == null ? "" : String(value) });
  }
  return result;
}

function Field({ label, wide, suffix, children }: { label: string; wide?: boolean; suffix?: string; children: ReactElement<{ id?: string }> }) {
  const id = useId();
  const control = cloneElement(children, { id });
  return <div className={wide ? "sell-field sell-field--wide" : "sell-field"}>
    <label htmlFor={id}>{label}</label>
    {suffix ? <span className="sell-money">{control}<small>{suffix}</small></span> : control}
  </div>;
}

function Options({ items }: { items: string[][] }) {
  return <>{items.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</>;
}

function Group({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return <section className="sell-group">
    <h3><span>{icon}</span>{title}</h3>
    <div className="sell-grid">{children}</div>
  </section>;
}

function errorText(cause: unknown, fallback: string) {
  return cause instanceof Error && cause.message ? cause.message : fallback;
}

export default function GuidedPostListingPage({ management = false }: { management?: boolean }) {
  const { id: editId } = useParams();
  const listingPath = management ? "/manager/products" : "/my-listings";
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<Form>(initialForm);
  const [catalog, setCatalog] = useState<Catalog>({ categories: [], brands: [], models: [] });
  const [catalogState, setCatalogState] = useState<"loading" | "ready" | "error">("loading");
  const [catalogRetry, setCatalogRetry] = useState(0);
  const [existing, setExisting] = useState<MarketplaceListing | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [vision, setVision] = useState<MarketplaceVisionResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [progress, setProgress] = useState("");
  const [removing, setRemoving] = useState(false);
  const [sent, setSent] = useState<MarketplaceListing | null>(null);
  const [error, setError] = useState("");
  const draft = useRef<Draft | null>(null);
  const uploadFiles = useRef(new Map<File, Promise<File>>());
  const selectedFiles = useRef<File[]>([]);
  const locked = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let active = true;
    setCatalogState("loading");
    void loadCatalog().then(result => {
      if (active) { setCatalog(result); setCatalogState("ready"); }
    }).catch(() => { if (active) setCatalogState("error"); });
    return () => { active = false; };
  }, [catalogRetry]);

  useEffect(() => {
    if (!editId) return;
    let active = true;
    void marketplaceAPI.ownListings().then(items => {
      if (!active) return;
      const item = items.find(value => value.publicId === editId);
      if (!item) throw new Error("Bạn không có quyền sửa tin này.");
      setExisting(item);
      setForm(listingForm(item));
      setStep(2);
    }).catch(cause => { if (active) setError(errorText(cause, "Không thể tải tin để chỉnh sửa.")); });
    return () => { active = false; };
  }, [editId]);

  useEffect(() => () => previews.forEach(url => URL.revokeObjectURL(url)), [previews]);

  const missing = [
    !form.categoryId && "Loại phương tiện",
    !form.title.trim() && "Tiêu đề",
    (!Number.isFinite(Number(form.price)) || Number(form.price) <= 0) && "Giá bán lớn hơn 0",
    !form.province.trim() && "Tỉnh/Thành phố",
    !form.description.trim() && "Mô tả",
  ].filter(Boolean);
  const matchingModels = catalog.models.filter(model => String(model.categoryId) === form.categoryId && String(model.brandId) === form.brandId);
  const modelSet = Boolean(form.categoryId && form.brandId);
  const modelPlaceholder = !modelSet ? "Chọn loại và hãng trước" : catalogState === "loading" ? "Đang tải dòng xe…" : matchingModels.length ? "Chọn dòng xe" : "Chưa có dòng phù hợp";
  const canKeepOldModel = Boolean(form.modelId && form.modelId === String(existing?.modelId) && !matchingModels.some(model => String(model.id) === form.modelId));
  const busy = Boolean(progress) || removing;
  const update = <K extends keyof Form>(key: K, value: Form[K]) => setForm(current => ({ ...current, [key]: value }));

  function goTo(next: number) {
    setStep(next);
    setError("");
    setConfirmed(false);
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: "start" });
    });
  }

  async function selectFiles(selected: File[]) {
    if (!selected.length) return;
    setError("");
    const accepted = selected.filter(file => ["image/jpeg", "image/png", "image/webp", "video/mp4", "video/webm"].includes(file.type)).slice(0, 12);
    if (!accepted.length) { setError("Chọn ảnh JPEG/PNG/WebP hoặc video MP4/WebM."); return; }
    if (accepted.some(file => file.size > 10 * 1024 * 1024)) { setError("Mỗi tệp tối đa 10 MB."); return; }
    if (accepted.reduce((sum, file) => sum + file.size, 0) > 20 * 1024 * 1024) { setError("Tổng dung lượng tối đa là 20 MB."); return; }

    selectedFiles.current = accepted;
    setFiles(accepted);
    setPreviews(accepted.map(file => URL.createObjectURL(file)));
    let preparing = Promise.resolve();
    uploadFiles.current = new Map(accepted.map(file => {
      const prepared = preparing.then(() => selectedFiles.current === accepted ? prepareListingUpload(file) : file);
      preparing = prepared.then(() => undefined);
      return [file, prepared];
    }));
    setVision(null);
    setAnalyzing(true);
    try {
      const result = await marketplaceAPI.analyzeMedia(accepted);
      if (selectedFiles.current !== accepted) return;
      setVision(result);
      const data = catalogState === "ready" ? catalog : await loadCatalog().catch(() => catalog);
      if (selectedFiles.current === accepted && !locked.current) {
        setForm(current => applyListingVision(current, result, data));
      }
    } catch {
      if (selectedFiles.current === accepted) {
        setVision({ visionAvailable: false, confidence: 0, detectedFeatures: [], imageFeedback: [], requiredFields: [] });
      }
    } finally {
      if (selectedFiles.current === accepted) setAnalyzing(false);
    }
  }

  async function submit() {
    if (step !== 3 || !confirmed || locked.current || busy || (editId && !existing)) return;
    if (missing.length) { goTo(2); return; }
    if (!files.length && !existing?.images.length && !draft.current?.uploaded.size) {
      goTo(1);
      setError("Tin đăng cần ít nhất một ảnh hoặc video.");
      return;
    }
    locked.current = true;
    setError("");
    try {
      setProgress("Đang lưu thông tin xe…");
      const payload = { ...form, ...Object.fromEntries(numberKeys.map(key => [key, form[key] ? Number(form[key]) : null])),
        categoryId: Number(form.categoryId), price: Number(form.price), addressText: null };
      const fingerprint = JSON.stringify(payload);
      const previous = draft.current;
      const id = previous?.id ?? editId;
      if (previous?.fingerprint !== fingerprint) {
        const saved = id ? await marketplaceAPI.editListing(id, payload) : await marketplaceAPI.createListing(payload);
        draft.current = { id: saved.publicId, fingerprint, uploaded: previous?.uploaded ?? new Set() };
      }

      const saved = draft.current!;
      for (const [index, file] of files.entries()) {
        if (saved.uploaded.has(file)) continue;
        setProgress(`Đang tải ảnh/video ${index + 1}/${files.length}…`);
        await marketplaceAPI.uploadListingImage(saved.id, await (uploadFiles.current.get(file) ?? Promise.resolve(file)));
        saved.uploaded.add(file);
      }
      setProgress("Đang gửi tin vào hàng chờ kiểm duyệt…");
      let submitted: MarketplaceListing;
      try {
        submitted = await marketplaceAPI.publishListing(saved.id);
      } catch (cause) {
        const current = await marketplaceAPI.ownListings().then(items => items.find(item => item.publicId === saved.id)).catch(() => undefined);
        if (!current || !["PENDING_REVIEW", "PUBLISHED"].includes(current.status)) throw cause;
        submitted = current;
      }
      setSent(submitted);
      requestAnimationFrame(() => {
        heading.current?.focus({ preventScroll: true });
        heading.current?.scrollIntoView({ block: "start" });
      });
    } catch (cause) {
      const message = errorText(cause, "Không thể gửi tin. Vui lòng thử lại.");
      setError(draft.current ? `${message} Nội dung đã lưu; các tệp tải thành công sẽ được giữ khi bạn thử lại.` : message);
    } finally {
      locked.current = false;
      setProgress("");
    }
  }

  const firstMedia = previews[0] || (existing?.images[0] ? resolveMarketplaceMediaUrl(existing.images[0]) : "");
  const firstIsVideo = files[0]?.type.startsWith("video/") || (!files.length && /\.(mp4|webm)(?:\?|$)/i.test(firstMedia));
  const modelName = matchingModels.find(item => String(item.id) === form.modelId)?.name;
  const brandName = catalog.brands.find(item => String(item.id) === form.brandId)?.name;

  return <main className={`sell-page ${management ? "sell-page--staff" : ""}`}>
    <div className="sell-shell">
      <Link to={management ? listingPath : "/products"} onClick={event => { if (busy) event.preventDefault(); }} className="sell-return"><ArrowLeft size={17} />{management ? "Quản lý tin" : "Quay lại danh sách xe"}</Link>
      <header className="sell-hero">
        <h1>{editId ? "Chỉnh sửa tin đăng" : "Đăng tin bán xe"}</h1>
        {!sent && <ol aria-label="Các bước đăng tin">
          {steps.map((label, index) => <li key={label} aria-current={step === index + 1 ? "step" : undefined} data-complete={step > index + 1}>
            <span>{step > index + 1 ? <Check size={14} /> : index + 1}</span>{label}
          </li>)}
        </ol>}
      </header>

      {sent ? <section className="sell-success">
        <span className="sell-success-icon"><CheckCircle2 size={34} /></span>
        <h2 ref={heading} tabIndex={-1}>Đã gửi tin kiểm duyệt</h2>
        <p><strong>{sent.title}</strong> đã được tiếp nhận. Bạn có thể theo dõi kết quả trong mục Tin của tôi.</p>
        <Link className="sell-button sell-button--primary" to={listingPath}>Xem tin của tôi <ArrowRight size={18} /></Link>
      </section> : <form onSubmit={event => event.preventDefault()} className="sell-form">
        <div className="sell-step-heading">
          <h2 ref={heading} tabIndex={-1}>{["Thêm ảnh hoặc video", "Thông tin xe và tin đăng", "Thông số và gửi kiểm duyệt"][step - 1]}</h2>
          <p>{["Chọn ảnh rõ toàn xe. Che thông tin cá nhân trên giấy tờ trước khi tải lên.", "Kiểm tra gợi ý AI và bổ sung các trường có dấu *.", "Điền thông số bạn biết và kiểm tra ảnh trước khi gửi."][step - 1]}</p>
        </div>

        {step === 1 && <section>
          <label className="sell-upload">
            <ImagePlus size={28} /><strong>Chọn ảnh hoặc video</strong>
            <span>Tối đa 12 tệp · Tổng 20 MB · AI xem 4 tệp đầu</span>
            <input type="file" multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" onChange={event => {
              const chosen = Array.from(event.target.files || []);
              event.currentTarget.value = "";
              void selectFiles(chosen);
            }} />
          </label>
          <div className="sell-media-grid">{previews.map((url, index) => files[index].type.startsWith("video/")
            ? <video key={url} src={url} controls />
            : <img key={url} src={url} alt={`Ảnh xe ${index + 1}`} />)}</div>
          {analyzing ? <p className="sell-note" role="status"><Loader2 className="animate-spin" size={18} />AI đang nhận diện xe. Bạn có thể tiếp tục điền thông tin.</p>
            : vision && <p className="sell-note" role="status">{vision.visionAvailable ? <CheckCircle2 size={18} /> : <CircleAlert size={18} />}
              {vision.visionAvailable ? `Đã nhận diện ${[vision.brand, vision.model].filter(Boolean).join(" ")}. Kiểm tra lại gợi ý ở bước tiếp theo.`
                : "AI chưa nhận diện được xe. Ảnh đã được giữ để bạn tiếp tục nhập thông tin."}</p>}
        </section>}

        {step === 2 && <div className="sell-details">
          <div className="sell-groups">
            <Group title="Nhận diện xe" icon={<Tag size={18} />}>
              <Field label="Loại phương tiện *">
                <select value={form.categoryId} onChange={event => setForm(current => ({ ...current, categoryId: event.target.value, modelId: "" }))}>
                  <option value="">{catalogState === "loading" ? "Đang tải danh mục…" : "Chọn loại xe"}</option>
                  {catalog.categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </Field>
              <Field label="Hãng xe">
                <select value={form.brandId} onChange={event => setForm(current => ({ ...current, brandId: event.target.value, modelId: "" }))}>
                  <option value="">Chọn hãng</option>{catalog.brands.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </Field>
              <Field label="Dòng xe">
                <select value={form.modelId} disabled={!matchingModels.length && !canKeepOldModel} onChange={event => update("modelId", event.target.value)}>
                  <option value="">{modelPlaceholder}</option>
                  {canKeepOldModel && <option value={form.modelId}>Giữ dòng xe đã lưu</option>}
                  {matchingModels.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </Field>
              <Field label="Tình trạng"><select value={form.condition} onChange={event => update("condition", event.target.value)}><Options items={conditions} /></select></Field>
              {modelSet && catalogState === "ready" && !matchingModels.length && !canKeepOldModel &&
                <p className="sell-grid-help">Bạn có thể ghi tên dòng xe vào tiêu đề khi danh mục chưa có mẫu phù hợp.</p>}
              {catalogState === "error" && <p className="sell-grid-help">Chưa tải được danh mục. <button type="button" onClick={() => setCatalogRetry(value => value + 1)}>Tải lại danh mục</button></p>}
            </Group>
            <Group title="Giá và khu vực" icon={<MapPin size={18} />}>
              <Field label="Giá bán *" suffix="VND"><input type="number" min="1" inputMode="numeric" value={form.price} onChange={event => update("price", event.target.value)} placeholder="Ví dụ 28000000" /></Field>
              <Field label="Hình thức"><select value={form.listingType} onChange={event => update("listingType", event.target.value)}><Options items={listingTypes} /></select></Field>
              <Field label="Tỉnh/Thành phố *"><input maxLength={120} value={form.province} onChange={event => update("province", event.target.value)} placeholder="Ví dụ TP. Hồ Chí Minh" /></Field>
              <Field label="Quận/Huyện"><input maxLength={120} value={form.district} onChange={event => update("district", event.target.value)} /></Field>
            </Group>
            <Group title="Nội dung tin" icon={<ClipboardList size={18} />}>
              <Field label="Tiêu đề *" wide><input maxLength={220} value={form.title} onChange={event => update("title", event.target.value)} placeholder="Ví dụ Honda Lead 125 2023 màu trắng" /></Field>
              <Field label="Mô tả *" wide><textarea rows={5} maxLength={10000} value={form.description} onChange={event => update("description", event.target.value)} placeholder="Tình trạng thực tế, bảo dưỡng và giấy tờ của xe" /></Field>
            </Group>
          </div>
          <aside className="sell-preview" aria-label="Xem trước tin">
            <div className="sell-preview-picture">
              {firstMedia && !firstIsVideo ? <img src={firstMedia} alt="Ảnh xem trước của xe" /> : firstIsVideo ? <FileVideo size={32} /> : <Camera size={32} />}
            </div>
            <div className="sell-preview-body">
              <h3>{form.title.trim() || [brandName, modelName].filter(Boolean).join(" ") || "Tiêu đề tin đăng"}</h3>
              <strong>{Number(form.price) > 0 ? formatMarketplacePrice(Number(form.price)) : "Chưa nhập giá"}</strong>
              {form.province && <p><MapPin size={15} />{[form.district, form.province].filter(Boolean).join(", ")}</p>}
              <div className="sell-preview-progress">
                <span>{5 - missing.length}/5 thông tin bắt buộc</span>
                <progress max={5} value={5 - missing.length} aria-label="Thông tin bắt buộc đã điền" />
              </div>
            </div>
          </aside>
        </div>}

        {existing?.images.length ? <div className="sell-existing">
          <h3>Tệp đã lưu</h3>
          <div className="sell-media-grid">{existing.images.map(url => <div key={url}>
            <a href={resolveMarketplaceMediaUrl(url)} target="_blank" rel="noreferrer">{/\.(mp4|webm)(?:\?|$)/i.test(url)
              ? "Xem video" : <img src={resolveMarketplaceMediaUrl(url)} alt="Ảnh xe đã lưu" />}</a>
            <button type="button" disabled={busy} onClick={async () => {
              setRemoving(true);
              setError("");
              try { setExisting(await marketplaceAPI.removeListingImage(existing.publicId, url)); }
              catch (cause) { setError(errorText(cause, "Không thể gỡ ảnh.")); }
              finally { setRemoving(false); }
            }}>Gỡ tệp</button>
          </div>)}</div>
        </div> : null}

        {step === 3 && <>
          <Group title="Thông số bổ sung" icon={<ClipboardList size={18} />}>
            {([
              ["manufactureYear", "Năm sản xuất"], ["registrationYear", "Năm đăng ký"], ["mileageKm", "Số km đã đi"],
              ["engineCapacityCc", "Dung tích động cơ (cc)"], ["rangeKm", "Tầm hoạt động (km)"], ["seats", "Số chỗ ngồi"], ["ownersCount", "Số đời chủ"],
            ] as const).map(([key, label]) => <Field key={key} label={label}><input type="number" min="0" value={form[key]} onChange={event => update(key, event.target.value)} /></Field>)}
            <Field label="Màu xe"><input maxLength={80} value={form.exteriorColor} onChange={event => update("exteriorColor", event.target.value)} /></Field>
            <Field label="Nhiên liệu"><select value={form.fuelType} onChange={event => update("fuelType", event.target.value)}><option value="">Chưa rõ</option><Options items={fuels} /></select></Field>
            <Field label="Hộp số"><select value={form.transmission} onChange={event => update("transmission", event.target.value)}><option value="">Chưa rõ</option><Options items={transmissions} /></select></Field>
            <Field label="Xuất xứ" wide><input maxLength={120} value={form.origin} onChange={event => update("origin", event.target.value)} /></Field>
          </Group>
          <div className="sell-toggles">
            <label><input type="checkbox" checked={form.negotiable} onChange={event => update("negotiable", event.target.checked)} />Có thể thương lượng</label>
            <label><input type="checkbox" checked={form.exchangeAllowed} onChange={event => update("exchangeAllowed", event.target.checked)} />Chấp nhận trao đổi</label>
          </div>
          <label className="sell-confirm">
            <input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />
            Tôi xác nhận thông tin và hình ảnh đúng với xe thực tế.
          </label>
        </>}

        {error && <p className="sell-note sell-note--error" role="alert"><CircleAlert size={18} />{error}</p>}
        {progress && <p className="sell-note" role="status"><Loader2 size={18} className="animate-spin" />{progress}</p>}
        <footer className="sell-footer">
          {step > 1 && <button type="button" className="sell-button" disabled={busy} onClick={() => goTo(step - 1)}><ArrowLeft size={17} />Quay lại</button>}
          {step < 3 ? <button type="button" className="sell-button sell-button--primary"
            disabled={busy || (step === 1 && !files.length && !existing?.images.length)}
            onClick={() => {
              if (step === 2 && missing.length) { setError(`Vui lòng bổ sung ${missing.join(", ")}.`); return; }
              goTo(step + 1);
            }}>Tiếp tục <ArrowRight size={18} /></button>
            : <button type="button" onClick={() => void submit()} disabled={busy || !confirmed || Boolean(editId && !existing)} className="sell-button sell-button--primary">
              {progress ? <><Loader2 size={18} className="animate-spin" />Đang xử lý</> : <>Gửi tin kiểm duyệt <ArrowRight size={18} /></>}
            </button>}
        </footer>
      </form>}
    </div>
  </main>;
}
