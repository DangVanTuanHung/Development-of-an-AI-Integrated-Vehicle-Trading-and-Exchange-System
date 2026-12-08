import { readMarketplaceFilters, writeMarketplaceFilters, type MarketplaceFilters } from "./marketplaceListingFilters";

export type SavedMarketplaceSearch = {
  id: number;
  name: string;
  filters: Record<string, string>;
  createdAt: string;
};

export function savedSearchFilters(filters: MarketplaceFilters, categoryId?: number, provinceLabel?: string) {
  const result: Record<string, string> = {};
  if (filters.keyword.trim()) result.q = filters.keyword.trim();
  if (categoryId) result.categoryId = String(categoryId);
  if (filters.province) result.province = provinceLabel || filters.province;
  if (filters.brandId) result.brandId = filters.brandId;
  if (filters.minPrice) result.minPrice = filters.minPrice;
  if (filters.maxPrice) result.maxPrice = filters.maxPrice;
  if (filters.sort) result.sort = filters.sort;
  return result;
}

export function savedSearchLink(saved: SavedMarketplaceSearch, categories: { id: number; slug: string }[]) {
  const data = new URLSearchParams(saved.filters);
  if (saved.filters.brandId) data.set("brand", saved.filters.brandId);
  const category = categories.find(item => String(item.id) === saved.filters.categoryId);
  if (category) data.set("category", category.slug === "xe-thuong-mai" ? "xe-tai" : category.slug);
  const params = writeMarketplaceFilters("", readMarketplaceFilters(data.toString()));
  return "/products" + (params.size ? "?" + params : "");
}
