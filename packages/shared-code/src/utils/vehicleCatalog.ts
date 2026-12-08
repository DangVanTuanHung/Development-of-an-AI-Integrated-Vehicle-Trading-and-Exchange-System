import { normalizeVehicleText } from "./marketplaceVehicleCategories";

export type VehicleCatalogEntry = {
  id: number; name: string; slug: string; active: boolean; brand_id?: number; category_id?: number;
};
export function filterVehicleCatalog<T extends VehicleCatalogEntry>(items: T[], keyword: string, status: string, brandId = "", categoryId = "") {
  const words = normalizeVehicleText(keyword).split(" ").filter(Boolean);
  return items.filter(item => words.every(word => normalizeVehicleText(item.name + " " + item.slug).includes(word))
    && (!status || item.active === (status === "active"))
    && (!brandId || String(item.brand_id) === brandId)
    && (!categoryId || String(item.category_id) === categoryId));
}

export function vehicleCatalogSlug(name: string) {
  return normalizeVehicleText(name).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
