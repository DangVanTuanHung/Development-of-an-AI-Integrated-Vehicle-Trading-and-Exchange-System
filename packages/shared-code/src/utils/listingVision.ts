export type ListingVision = {
  visionAvailable?: boolean;
  categorySlug?: unknown; brand?: unknown; model?: unknown; variant?: unknown;
  title?: unknown; description?: unknown; condition?: unknown;
  manufactureYear?: unknown; registrationYear?: unknown; mileageKm?: unknown;
  exteriorColor?: unknown; fuelType?: unknown; transmission?: unknown;
  engineCapacityCc?: unknown; rangeKm?: unknown; seats?: unknown; origin?: unknown;
};

export type VisionCatalog = {
  categories: { id: number; slug: string }[];
  brands: { id: number; name: string; slug?: string }[];
  models: { id: number; name: string; slug?: string; brandId: number; categoryId: number }[];
};

export type VisionListingForm = {
  categoryId: string; brandId: string; modelId: string; title: string; description: string;
  condition: string; manufactureYear: string; registrationYear: string; mileageKm: string;
  exteriorColor: string; fuelType: string; transmission: string; engineCapacityCc: string;
  rangeKm: string; seats: string; origin: string;
};

const normalized = (value: unknown) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const text = (value: unknown, max: number) => typeof value === "string" ? value.trim().slice(0, max) : "";

const integer = (value: unknown, min: number, max: number) => {
  if (value == null || value === "") return "";
  const number = typeof value === "number" ? value : Number(value);
  return Number.isInteger(number) && number >= min && number <= max ? String(number) : "";
};

/** Fill every supported field that AI can justify, while preserving values already entered by the seller. */
export function applyListingVision<T extends VisionListingForm>(form: T, vision: ListingVision, catalog: VisionCatalog): T {
  if (!vision.visionAvailable) return form;
  const next = { ...form };
  const fill = (key: keyof VisionListingForm, value: string) => {
    if (value && !next[key]) (next as Record<string, unknown>)[key] = value;
  };

  const slug = text(vision.categorySlug, 40).toLowerCase();
  const category = catalog.categories.find(item => item.slug === slug);
  if (category) fill("categoryId", String(category.id));
  const categoryId = Number(next.categoryId);

  const brandName = normalized(vision.brand);
  const brand = brandName ? catalog.brands.find(item => normalized(item.name) === brandName || normalized(item.slug) === brandName) : undefined;
  if (brand) fill("brandId", String(brand.id));
  const brandId = Number(next.brandId);
  const modelName = normalized(vision.model);
  if (modelName && brandId && categoryId) {
    const brandPrefix = normalized(catalog.brands.find(item => item.id === brandId)?.name);
    const withoutBrand = (value: string) => brandPrefix && value.startsWith(brandPrefix + " ") ? value.slice(brandPrefix.length + 1) : value;
    const suggestedName = withoutBrand(modelName);
    const variant = normalized(vision.variant);
    const matches = (name: string) => catalog.models.find(item => item.brandId === brandId && item.categoryId === categoryId
      && [withoutBrand(normalized(item.name)), withoutBrand(normalized(item.slug))].includes(name));
    const model = matches(suggestedName) || (variant ? matches(suggestedName + " " + variant) : undefined);
    if (model) fill("modelId", String(model.id));
  }

  const suggestedTitle = text(vision.title, 220) || [vision.brand, vision.model, vision.variant, vision.manufactureYear]
    .filter(value => value != null && value !== "").map(String).join(" ").slice(0, 220);
  fill("title", suggestedTitle);
  fill("description", text(vision.description, 10000));
  fill("manufactureYear", integer(vision.manufactureYear, 1886, new Date().getFullYear() + 1));
  fill("registrationYear", integer(vision.registrationYear, 1886, new Date().getFullYear() + 1));
  fill("mileageKm", integer(vision.mileageKm, 0, 2_000_000));
  fill("exteriorColor", text(vision.exteriorColor, 80));
  fill("engineCapacityCc", integer(vision.engineCapacityCc, 1, 20_000));
  fill("rangeKm", integer(vision.rangeKm, 1, 5_000));
  fill("seats", integer(vision.seats, 1, 100));
  fill("origin", text(vision.origin, 120));
  const fuel = text(vision.fuelType, 30).toUpperCase();
  if (["GASOLINE", "DIESEL", "ELECTRIC", "HYBRID", "OTHER"].includes(fuel)) fill("fuelType", fuel);
  const transmission = text(vision.transmission, 30).toUpperCase();
  if (["AUTOMATIC", "MANUAL", "CVT", "SINGLE_SPEED", "OTHER"].includes(transmission)) fill("transmission", transmission);
  const condition = text(vision.condition, 30).toUpperCase();
  if (["NEW", "LIKE_NEW", "USED", "RESTORED", "DAMAGED"].includes(condition) && form.condition === "USED") next.condition = condition;
  return next;
}
