import type { MarketplaceCategory, MarketplaceListing } from "./marketplace";

export const vehicleCategories = [
  { key: "oto", label: "Ô tô", image: "oto" },
  { key: "oto-dien", label: "Ô tô điện", image: "oto-dien" },
  { key: "xe-may", label: "Xe máy", image: "xe-may" },
  { key: "xe-may-dien", label: "Xe máy điện", image: "xe-may-dien" },
  { key: "xe-dap-dien", label: "Xe đạp điện", image: "xe-dap-dien" },
  { key: "xe-tai", label: "Xe tải, xe ben", image: "xe-tai" },
  { key: "xe-dap", label: "Xe đạp", image: "xe-dap" },
  { key: "phuong-tien-khac", label: "Phương tiện khác", image: "phuong-tien-khac" },
  { key: "phu-tung-xe", label: "Phụ tùng xe", image: "phu-tung-xe" },
] as const;
export type VehicleCategoryKey = typeof vehicleCategories[number]["key"];

export const normalizeVehicleText = (value: string) => value.normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase()
  .replace(/[^a-z0-9+]+/g, " ").trim().replace(/\s+/g, " ");

export const provinceKey = (value: string) => {
  const normalized = normalizeVehicleText(value).replace(/^(thanh pho|tp|tinh)\s+/, "");
  return ["hcm", "tphcm", "sai gon"].includes(normalized) ? "ho chi minh" : normalized;
};

// Listing categories are stored explicitly. Never infer them from a title or photo.
const categoryKeysBySlug: Record<string, VehicleCategoryKey> = {
  ...Object.fromEntries(vehicleCategories.map(({ key }) => [key, key])),
  'xe-thuong-mai': 'xe-tai',
};

export const listingCategory = (listing: MarketplaceListing, categories: MarketplaceCategory[]): VehicleCategoryKey | undefined => {
  const category = categories.find((item) => item.id === listing.categoryId);
  return category ? categoryKeysBySlug[category.slug] : undefined;
};
