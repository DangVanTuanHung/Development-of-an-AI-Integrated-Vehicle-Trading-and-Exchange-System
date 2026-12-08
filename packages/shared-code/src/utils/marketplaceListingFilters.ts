import { listingCategory, normalizeVehicleText, provinceKey, vehicleCategories, type VehicleCategoryKey } from "./marketplaceVehicleCategories";

export const marketplaceSortOptions = [
  { value: "newest", label: "Mới đăng" },
  { value: "priceAsc", label: "Giá tăng dần" },
  { value: "priceDesc", label: "Giá giảm dần" },
  { value: "mileage", label: "Số km thấp trước" },
] as const;

export type MarketplaceSort = typeof marketplaceSortOptions[number]["value"];
export type MarketplaceFilters = {
  keyword: string;
  category: VehicleCategoryKey | "";
  province: string;
  brandId: string;
  minPrice: string;
  maxPrice: string;
  sort: MarketplaceSort;
};

export const emptyMarketplaceFilters: MarketplaceFilters = {
  keyword: "", category: "", province: "", brandId: "", minPrice: "", maxPrice: "", sort: "newest",
};

type FilterableListing = {
  categoryId: number;
  brandId?: number | null;
  brandName?: string | null;
  modelName?: string | null;
  title: string;
  description: string;
  province: string;
  district?: string | null;
  price: number;
  mileageKm?: number | null;
};

export function invalidMarketplacePrice(filters: Pick<MarketplaceFilters, "minPrice" | "maxPrice">) {
  const isAmount = (value: string) => !value || (/^\d{1,15}$/.test(value) && Number.isSafeInteger(Number(value)));
  return !isAmount(filters.minPrice) || !isAmount(filters.maxPrice)
    || Boolean(filters.minPrice && filters.maxPrice && Number(filters.minPrice) > Number(filters.maxPrice));
}

export function filterMarketplaceListings<T extends FilterableListing>(
  listings: T[],
  categories: { id: number; slug: string }[],
  filters: MarketplaceFilters,
) {
  const keyword = normalizeVehicleText(filters.keyword);
  const minimum = filters.minPrice ? Number(filters.minPrice) : 0;
  const maximum = filters.maxPrice ? Number(filters.maxPrice) : Number.POSITIVE_INFINITY;
  const filtered = listings.filter(item => {
    const kind = listingCategory(item, categories);
    const label = vehicleCategories.find(entry => entry.key === kind)?.label || "";
    const text = normalizeVehicleText([item.title, item.description, item.brandName, item.modelName, item.province, item.district, label].filter(Boolean).join(" "));
    return (!filters.category || kind === filters.category)
      && (!filters.province || provinceKey(item.province) === filters.province)
      && (!filters.brandId || String(item.brandId) === filters.brandId)
      && item.price >= minimum && item.price <= maximum
      && (!keyword || keyword.split(" ").every(word => text.includes(word)));
  });

  if (filters.sort === "priceAsc") filtered.sort((left, right) => left.price - right.price);
  if (filters.sort === "priceDesc") filtered.sort((left, right) => right.price - left.price);
  if (filters.sort === "mileage") filtered.sort((left, right) =>
    (left.mileageKm ?? Number.MAX_SAFE_INTEGER) - (right.mileageKm ?? Number.MAX_SAFE_INTEGER));
  return filtered;
}

export function marketplaceProvinceOptions(listings: { province: string }[]) {
  const provinces = new Map<string, string>();
  for (const label of listings.map(item => item.province)) {
    const key = provinceKey(label);
    if (key && !provinces.has(key)) provinces.set(key, label);
  }
  return [...provinces].map(([value, label]) => ({ value, label })).sort((left, right) => left.label.localeCompare(right.label, "vi"));
}
