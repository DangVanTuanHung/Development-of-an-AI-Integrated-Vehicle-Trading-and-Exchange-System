import { ArrowRight, ArrowUpRight, Car, ChevronDown, Heart, MapPin, Search, ShieldCheck, SlidersHorizontal, Sparkles, X, Zap } from "lucide-react";
import { type FormEvent, type MouseEvent, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useAuth } from "@ebike/shared-code/hooks";
import { formatMarketplacePrice, marketplaceAPI, resolveMarketplaceMediaUrl, type MarketplaceBrand, type MarketplaceCategory, type MarketplaceListing } from "../services/marketplace";

import { vehicleCategories, type VehicleCategoryKey } from "../services/vehicleCategories";
import { emptyMarketplaceFilters, filterMarketplaceListings, invalidMarketplacePrice, marketplaceProvinceOptions, readMarketplaceFilters, writeMarketplaceFilters, type MarketplaceFilters } from "../../../shared-code/src/utils/marketplaceListingFilters";
import MarketplaceAdvancedFilters from "../components/MarketplaceAdvancedFilters";
import MarketplaceRecentViews from "../components/MarketplaceRecentViews";
import MarketplaceSavedSearches from "../components/MarketplaceSavedSearches";
import { ListingCompareButton } from "../components/ListingComparisonSelection";
import "../styles/marketplace-browse.css";

const conditionLabel: Record<string, string> = { NEW: "Mới", LIKE_NEW: "Như mới", USED: "Đã sử dụng", RESTORED: "Phục hồi", DAMAGED: "Cần sửa chữa" };

const MarketplaceBrowsePage = () => {
  const location = useLocation();
  const [, setSearchParams] = useSearchParams();
  const { isAuthenticated, user } = useAuth();
  const [listings, setListings] = useState<MarketplaceListing[]>([]);
  const [categories, setCategories] = useState<MarketplaceCategory[]>([]);
  const [brands, setBrands] = useState<MarketplaceBrand[]>([]);
  const applied = useMemo(() => readMarketplaceFilters(location.search), [location.search]);
  const [draft, setDraft] = useState<MarketplaceFilters>(applied);
  const [filterError, setFilterError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [favoritePending, setFavoritePending] = useState<Set<string>>(new Set());
  const [favoriteError, setFavoriteError] = useState("");
  const favoriteRequests = useRef(new Map<string, number>());
  const favoriteVersion = useRef(0);
  const accountId = user?.id == null ? 0 : Number(user.id);
  const currentAccount = useRef(accountId);
  currentAccount.current = accountId;

  useEffect(() => { setDraft(applied); setFilterError(""); }, [applied]);
  useEffect(() => {
    let active = true;
    void marketplaceAPI.brands().then(items => { if (active) setBrands(items); }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    let pending = false;
    const load = async (showLoading: boolean) => {
      if (pending) return;
      pending = true;
      if (showLoading) {
        setLoading(true);
        setLoadError("");
      }
      void marketplaceAPI.categories().then((items) => {
        if (active) setCategories(items);
      }).catch(() => undefined);

      try {
        const items = await marketplaceAPI.listings();
        if (active) {
          setListings(items);
          setLoadError("");
        }
      } catch {
        if (active && showLoading) setLoadError("Chưa tải được danh sách xe.");
      } finally {
        pending = false;
        if (active) setLoading(false);
      }
    };
    const sync = () => {
      if (document.visibilityState === "visible") void load(false);
    };
    void load(true);
    const interval = window.setInterval(sync, 30000);
    window.addEventListener("focus", sync);
    return () => { active = false; window.clearInterval(interval); window.removeEventListener("focus", sync); };
  }, [loadAttempt]);

  useEffect(() => {
    setFavoriteIds(new Set());
    setFavoritePending(new Set());
    setFavoriteError("");
    favoriteVersion.current++;
    if (!isAuthenticated) return;
    let active = true;
    const sync = () => {
      if (document.visibilityState !== "visible") return;
      const snapshot = favoriteVersion.current;
      void marketplaceAPI.favoriteListings().then((items) => {
        if (active && snapshot === favoriteVersion.current) setFavoriteIds(new Set(items.map((item) => item.publicId)));
      }).catch(() => undefined);
    };
    sync();
    const interval = window.setInterval(sync, 30000);
    window.addEventListener("focus", sync);
    return () => { active = false; window.clearInterval(interval); window.removeEventListener("focus", sync); };
  }, [isAuthenticated, accountId]);

  useEffect(() => {
    if (location.hash !== "#vehicle-search") return;
    const frame = window.requestAnimationFrame(() => {
      const form = document.getElementById("vehicle-search");
      form?.scrollIntoView({ behavior: "smooth", block: "start" });
      form?.querySelector<HTMLInputElement>('input[type="search"]')?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [location.hash, location.key]);

  const toggleFavorite = async (event: MouseEvent, item: MarketplaceListing) => {
    event.preventDefault(); event.stopPropagation();
    setFavoriteIds(new Set());
    setFavoritePending(new Set());
    setFavoriteError("");
    favoriteVersion.current++;
    if (!isAuthenticated) { window.location.href = "/auth"; return; }
    const id = item.publicId;
    if (favoriteRequests.current.get(id) === accountId) return;
    favoriteRequests.current.set(id, accountId);
    favoriteVersion.current++;
    setFavoriteError("");
    setFavoritePending(current => new Set(current).add(id));
    try {
      const result = await marketplaceAPI.setFavorite(id, !favoriteIds.has(id));
      if (accountId !== currentAccount.current) return;
      favoriteVersion.current++;
      setFavoriteIds(current => {
        const next = new Set(current);
        result.saved ? next.add(id) : next.delete(id);
        return next;
      });
    } catch {
      if (accountId === currentAccount.current) setFavoriteError("Không thể cập nhật yêu thích. Hãy thử lại.");
    } finally {
      if (favoriteRequests.current.get(id) === accountId) favoriteRequests.current.delete(id);
      if (accountId === currentAccount.current) setFavoritePending(current => { const next = new Set(current); next.delete(id); return next; });
    }
  };
  const visible = useMemo(() => filterMarketplaceListings(listings, categories, applied), [listings, categories, applied]);
  const provinces = useMemo(() => marketplaceProvinceOptions(listings), [listings]);
  const scrollToResults = () => document.getElementById("vehicle-results")?.scrollIntoView({ behavior: "smooth", block: "start" });
  const applyFilters = (next: MarketplaceFilters) => {
    if (invalidMarketplacePrice(next)) {
      setFilterError("Nhập khoảng giá hợp lệ theo đồng Việt Nam. Giá thấp nhất cần nhỏ hơn hoặc bằng giá cao nhất.");
      return;
    }
    setFilterError("");
    setSearchParams(writeMarketplaceFilters(location.search, next));
    scrollToResults();
  };
  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    applyFilters(draft);
  };
  const selectCategory = (key: VehicleCategoryKey) => {
    const next: MarketplaceFilters = { ...draft, category: draft.category === key ? "" : key };
    setDraft(next);
    applyFilters(next);
  };
  const clearFilters = () => {
    setDraft(emptyMarketplaceFilters);
    applyFilters(emptyMarketplaceFilters);
  };
  const hasFilters = Object.keys(emptyMarketplaceFilters).some(key => applied[key as keyof MarketplaceFilters] !== emptyMarketplaceFilters[key as keyof MarketplaceFilters]);
  return (
    <div className="min-h-screen bg-[#fff8f5] pb-24 pt-28 text-[#171329]">
      <section className="relative mx-4 min-h-[540px] overflow-hidden rounded-[38px] bg-[#12082d] text-white shadow-[0_30px_90px_rgba(35,14,75,.28)] sm:mx-6">
        <img src="/images/motionx-marketplace-hero.png" alt="Các phương tiện điện trên cung đường hiện đại" className="absolute inset-0 h-full w-full object-cover object-center" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#100628]/95 via-[#1d0a3b]/70 to-transparent" />
        <div className="relative mx-auto max-w-[1400px] px-7 pb-40 pt-16 sm:px-12 lg:px-16 lg:pt-20">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-bold uppercase tracking-[.18em] text-cyan-200 backdrop-blur-xl"><Sparkles size={15} /> Marketplace thế hệ mới</div>
          <h1 className="mt-7 max-w-3xl text-5xl font-extrabold leading-[.96] tracking-[-.055em] sm:text-7xl">Lướt xe chất.<br /><span className="bg-gradient-to-r from-cyan-200 via-fuchsia-300 to-orange-200 bg-clip-text text-transparent">Chốt deal an tâm.</span></h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-white/70 sm:text-lg">Khám phá phương tiện phù hợp, trò chuyện trực tiếp và giao dịch có lớp bảo vệ ngay trên MOTIONX.</p>
          <div className="mt-7 flex flex-wrap gap-3 text-sm font-semibold text-white/80"><span className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 backdrop-blur"><ShieldCheck size={16} className="text-emerald-300" />Người bán xác thực</span><span className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 backdrop-blur"><Zap size={16} className="text-amber-300" />Trao đổi tức thì</span></div>
        </div>
      </section>

      <section className="vehicle-discovery" aria-label="Tìm kiếm và danh mục phương tiện">
        <form id="vehicle-search" onSubmit={submitSearch} role="search" aria-label="Tìm kiếm xe" className="vehicle-search flex-wrap scroll-mt-28">
          <label className="vehicle-search__keyword">
            <Search size={23} aria-hidden="true" />
            <input type="search" value={draft.keyword} maxLength={200} onChange={event => setDraft({ ...draft, keyword: event.target.value })} placeholder="Tìm xe cộ..." aria-label="Từ khóa tìm xe" />
          </label>
          <div className="vehicle-search__filters">
            <div className="vehicle-search__select vehicle-search__region">
              <MapPin size={19} aria-hidden="true" />
              <select aria-label="Chọn khu vực" value={draft.province} onChange={event => setDraft({ ...draft, province: event.target.value })}>
                <option value="">Chọn khu vực</option>
                {provinces.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
              <ChevronDown size={16} aria-hidden="true" />
            </div>
            <div className="vehicle-search__select vehicle-search__category">
              <Car size={19} aria-hidden="true" />
              <select aria-label="Chọn loại xe" value={draft.category} onChange={event => setDraft({ ...draft, category: event.target.value as VehicleCategoryKey | "" })}>
                <option value="">Tất cả xe cộ</option>
                {vehicleCategories.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
              </select>
              <ChevronDown size={16} aria-hidden="true" />
            </div>
            <button type="submit" className="vehicle-search__submit">Tìm xe <ArrowRight size={17} aria-hidden="true" /></button>
          </div>
          <MarketplaceAdvancedFilters filters={draft} brands={brands} setFilters={setDraft} />
          {filterError && <p role="alert" className="w-full text-sm text-red-700">{filterError}</p>}
        </form>

        <nav className="vehicle-categories" aria-label="Danh mục xe">
          {vehicleCategories.map((item) => (
            <button key={item.key} type="button" onClick={() => selectCategory(item.key)} aria-pressed={applied.category === item.key} className={`vehicle-category${applied.category === item.key ? " vehicle-category--active" : ""}`}>
              <img src={`/images/vehicle-categories-motionx/${item.image}.webp`} alt="" width={96} height={96} />
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      </section>

      <main id="vehicle-results" className="mx-auto max-w-[1480px] scroll-mt-28 px-5 py-12 sm:px-8 lg:px-12" aria-busy={loading}>
        <div className="mb-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div><p className="text-xs font-bold uppercase tracking-[.18em] text-violet-600">Marketplace</p><h2 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">Phương tiện đang được quan tâm</h2></div>
          <div className="flex flex-wrap items-center gap-3">
            <Link to="/compare-listings" className="compare-secondary">So sánh phương tiện</Link>
            <p role="status" aria-live="polite" className="text-sm text-slate-500">{loading ? "Đang tải xe..." : loadError && listings.length === 0 ? "" : `${visible.length} tin đăng${applied.category ? ` · ${vehicleCategories.find((item) => item.key === applied.category)?.label}` : ""}`}</p>
            {hasFilters ? <button type="button" onClick={clearFilters} className="inline-flex items-center gap-1.5 rounded-full border border-violet-200 bg-white px-4 py-2 text-sm font-semibold text-violet-700 hover:bg-violet-50"><X size={15} />Xóa bộ lọc</button> : null}
          </div>
        </div>

        {isAuthenticated && <MarketplaceRecentViews key={"recent-" + accountId} />}
        {isAuthenticated && <MarketplaceSavedSearches key={accountId} filters={applied} categories={categories} provinces={provinces} />}
        {favoriteError && <p role="alert" className="mb-5 text-sm text-red-700">{favoriteError}</p>}
        {loadError ? <div role="alert" className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-900">{loadError} <button type="button" onClick={() => setLoadAttempt((attempt) => attempt + 1)} className="font-bold underline">Thử lại</button></div> : null}

        {loading ? <div className="grid min-h-64 place-items-center text-slate-500">Đang tải marketplace...</div> : (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {visible.map((item) => (
              <article key={item.publicId} className="group overflow-hidden rounded-[28px] border border-violet-100 bg-white shadow-[0_12px_40px_rgba(52,28,90,.08)] transition hover:-translate-y-1.5 hover:shadow-[0_22px_60px_rgba(105,52,170,.17)]">
                <div className="relative h-64 overflow-hidden bg-violet-50">
                  <Link to={`/listing/${item.publicId}`} className="block h-full" aria-label={`Xem tin ${item.title}`}>
                  {item.imageUrl ? (/\.(mp4|webm)$/i.test(item.imageUrl) ? <video src={resolveMarketplaceMediaUrl(item.imageUrl)} muted playsInline className="h-full w-full bg-black object-cover" /> : <img src={resolveMarketplaceMediaUrl(item.imageUrl)} alt={item.title} className="h-full w-full bg-white object-contain p-3 transition duration-700 group-hover:scale-[1.02]" />) : <div className="grid h-full place-items-center"><Car size={48} className="text-violet-200" /></div>}
                  </Link>
                  <ListingCompareButton listing={item} className="absolute bottom-4 right-4" />
                  <span className="pointer-events-none absolute left-4 top-4 rounded-full bg-white/90 px-3 py-1.5 text-[11px] font-bold text-violet-700 backdrop-blur">{conditionLabel[item.condition]}</span>
                  <button type="button" onClick={(event) => void toggleFavorite(event, item)} aria-label={favoriteIds.has(item.publicId) ? "Bỏ yêu thích" : "Yêu thích"} aria-pressed={favoriteIds.has(item.publicId)} disabled={favoritePending.has(item.publicId)} className={`absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full shadow-lg backdrop-blur ${favoriteIds.has(item.publicId) ? "bg-violet-600 text-white" : "bg-white/90 text-violet-700"}`}><Heart size={18} fill={favoriteIds.has(item.publicId) ? "currentColor" : "none"} /></button>
                  {item.exchangeAllowed ? <span className="absolute bottom-4 left-4 rounded-full bg-cyan-300 px-3 py-1.5 text-[11px] font-bold text-slate-900">Có trao đổi</span> : null}
                </div>
                <Link to={`/listing/${item.publicId}`} className="block px-6 pt-6">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500"><MapPin size={14} />{item.district ? `${item.district}, ` : ""}{item.province}</p>
                  <h3 className="mt-3 line-clamp-2 text-xl font-extrabold tracking-tight group-hover:text-violet-700">{item.title}</h3>
                  <p className="mt-3 text-2xl font-extrabold text-violet-700">{formatMarketplacePrice(item.price)}</p>
                  {item.manufactureYear || item.mileageKm != null ? <p className="mt-3 text-sm text-slate-500">{item.manufactureYear ? `Đời ${item.manufactureYear}` : ""}{item.manufactureYear && item.mileageKm != null ? " • " : ""}{item.mileageKm != null ? `${item.mileageKm.toLocaleString("vi-VN")} km` : ""}</p> : null}
                </Link>
                <div className="mx-6 mb-6 mt-5 flex items-center justify-between border-t border-violet-50 pt-4 text-sm"><span className="text-slate-500">Đăng bởi <Link to={`/seller/${item.sellerId}`} className="font-bold text-violet-700 hover:underline">{item.sellerName}</Link></span><Link to={`/listing/${item.publicId}`} aria-label={`Xem tin ${item.title}`} className="grid h-10 w-10 place-items-center rounded-full bg-[#171329] text-white"><ArrowUpRight size={17} /></Link></div>
              </article>
            ))}
          </div>
        )}
        {!loading && !loadError && visible.length === 0 ? <div className="rounded-3xl border border-dashed border-violet-200 bg-white p-16 text-center text-slate-500"><SlidersHorizontal className="mx-auto mb-4 text-violet-400" />Không tìm thấy phương tiện phù hợp.<button type="button" onClick={clearFilters} className="mx-auto mt-4 block font-semibold text-violet-700 underline">Xóa bộ lọc để xem tất cả xe</button></div> : null}
      </main>
    </div>
  );
};

export default MarketplaceBrowsePage;
