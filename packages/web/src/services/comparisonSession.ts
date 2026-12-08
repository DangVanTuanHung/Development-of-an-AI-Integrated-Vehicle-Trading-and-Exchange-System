import type { ComparisonAnalysis, ComparisonPriority, ListingComparison } from "./listingComparison";

export type ComparisonSession = {
  budget: string;
  needs: string;
  priority: ComparisonPriority;
  analysis: ComparisonAnalysis | null;
  scrollTop: number;
};
const prefix = "motionx-comparison-session-v1:";
const memory = new Map<string, ComparisonSession>();
const priorities = new Set(["BALANCED", "PRICE", "MILEAGE", "YEAR", "RANGE"]);
const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every(item => typeof item === "string");

export function comparisonSignature(comparison: ListingComparison) {
  return JSON.stringify(comparison.listings.map(item => ({
    publicId: item.publicId, title: item.title, price: item.price, categoryId: item.categoryId,
    condition: item.condition, status: item.status, manufactureYear: item.manufactureYear,
    registrationYear: item.registrationYear, mileageKm: item.mileageKm, fuelType: item.fuelType,
    transmission: item.transmission, engineCapacityCc: item.engineCapacityCc, rangeKm: item.rangeKm,
    seats: item.seats, ownersCount: item.ownersCount, exteriorColor: item.exteriorColor,
    origin: item.origin, province: item.province, district: item.district,
    negotiable: item.negotiable, exchangeAllowed: item.exchangeAllowed,
  })));
}
function validAnalysis(value: unknown, idsKey: string): value is ComparisonAnalysis {
  if (!value || typeof value !== "object") return false;
  const data = value as ComparisonAnalysis;
  return typeof data.aiUsed === "boolean"
    && (data.recommendedPublicId === null || idsKey.split(",").includes(data.recommendedPublicId))
    && strings(data.recommendationReasons) && strings(data.caveats)
    && Array.isArray(data.comparison?.listings)
    && data.comparison.listings.map(item => item?.publicId).join(",") === idsKey
    && Array.isArray(data.assessments)
    && data.assessments.every(item => item && typeof item.publicId === "string"
      && strings(item.advantages) && strings(item.limitations) && strings(item.missingData));
}
export function readComparisonSession(idsKey: string, accountScope = "guest"): ComparisonSession | null {
  if (!idsKey) return null;
  const key = accountScope + ":" + idsKey;
  try {
    const raw = sessionStorage.getItem(prefix + key);
    if (raw) {
      const data = JSON.parse(raw) as ComparisonSession;
      if (typeof data.budget === "string" && typeof data.needs === "string" && priorities.has(data.priority)) {
        return { ...data, analysis: validAnalysis(data.analysis, idsKey) ? data.analysis : null,
          scrollTop: Number.isFinite(data.scrollTop) && data.scrollTop >= 0 ? data.scrollTop : 0 };
      }
    }
  } catch { /* Private browsing or corrupt storage must not break comparisons. */ }
  return memory.get(key) || null;
}
export function saveComparisonSession(idsKey: string, session: ComparisonSession, accountScope = "guest") {
  if (!idsKey) return;
  const key = accountScope + ":" + idsKey;
  memory.set(key, session);
  try { sessionStorage.setItem(prefix + key, JSON.stringify(session)); } catch { /* Keep in-memory navigation support. */ }
}
