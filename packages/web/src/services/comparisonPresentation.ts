import type { MarketplaceListing } from "./marketplace";
import { formatMarketplacePrice as money } from "./marketplace";
import type { ListingComparison } from "./listingComparison";

export type ComparisonMetric = "price" | "mileageKm" | "manufactureYear";
const integer = (value: number) => value.toLocaleString("vi-VN");

export function advantageLabel(metric: ComparisonMetric | undefined, item: MarketplaceListing, items: MarketplaceListing[]) {
  if (!metric || items.length < 2 || !items.every(other => other.categoryId === item.categoryId)) return null;
  const value = item[metric];
  const values = items.map(other => other[metric]).filter((entry): entry is number => entry != null && (metric !== "price" || entry > 0));
  if (value == null || values.length < 2 || new Set(values).size < 2) return null;
  const higher = metric === "manufactureYear";
  const best = higher ? Math.max(...values) : Math.min(...values);
  if (value !== best) return null;
  if (values.filter(entry => entry === best).length > 1) {
    return metric === "price" ? "Cùng mức giá thấp nhất" : metric === "mileageKm" ? "Cùng số km thấp nhất" : "Cùng năm sản xuất mới nhất";
  }
  const others = values.filter(entry => entry !== best);
  const next = higher ? Math.max(...others) : Math.min(...others);
  const delta = Math.abs(best - next);
  const suffix = items.length === 3 ? " so với xe gần nhất" : "";
  return metric === "price" ? "Rẻ hơn " + money(delta) + suffix
    : metric === "mileageKm" ? "Ít hơn " + integer(delta) + " km" + suffix
    : "Mới hơn " + integer(delta) + " năm" + suffix;
}

export function pairInsights(pair: ListingComparison["differences"][number], items: MarketplaceListing[]) {
  const left = items.find(item => item.publicId === pair.leftId);
  const right = items.find(item => item.publicId === pair.rightId);
  const name = (id: string) => items.find(item => item.publicId === id)?.title || "Xe";
  return [
    { key: "price", label: "Giá mua",
      value: pair.priceDifference == null ? "Chưa đủ thông tin" : pair.priceDifference === 0 ? "Giá bằng nhau" : "Rẻ hơn " + money(Math.abs(pair.priceDifference)),
      winnerId: pair.priceDifference == null || pair.priceDifference === 0 ? null : pair.priceDifference > 0 ? pair.leftId : pair.rightId,
      detail: pair.priceDifference == null ? "Cần hỏi lại người bán về giá." : pair.priceDifference === 0 ? "Hai xe có cùng giá đăng bán." : name(pair.priceDifference > 0 ? pair.leftId : pair.rightId) },
    { key: "mileage", label: "Quãng đường đã đi",
      value: pair.mileageDifference == null ? "Chưa đủ thông tin" : pair.mileageDifference === 0 ? "Số km bằng nhau" : "Ít hơn " + integer(Math.abs(pair.mileageDifference)) + " km",
      winnerId: pair.mileageDifference == null || pair.mileageDifference === 0 ? null : pair.mileageDifference > 0 ? pair.leftId : pair.rightId,
      detail: pair.mileageDifference == null ? "Cần xác nhận số km của xe." : pair.mileageDifference === 0 ? "Hai xe được khai báo cùng số km." : name(pair.mileageDifference > 0 ? pair.leftId : pair.rightId) },
    { key: "year", label: "Năm sản xuất",
      value: pair.yearDifference == null ? "Chưa đủ thông tin" : pair.yearDifference === 0 ? "Cùng năm sản xuất" : "Mới hơn " + integer(Math.abs(pair.yearDifference)) + " năm",
      winnerId: pair.yearDifference == null || pair.yearDifference === 0 ? null : pair.yearDifference > 0 ? pair.rightId : pair.leftId,
      detail: pair.yearDifference == null ? "Cần xác nhận năm sản xuất." : pair.yearDifference === 0 ? String(left?.manufactureYear || right?.manufactureYear || "") : name(pair.yearDifference > 0 ? pair.rightId : pair.leftId) },
  ];
}

// Translate fixed factual statements without adding claims about vehicle quality or running costs.
export function customerComparisonText(text: string) {
  return text
    .replace(/^Năm sản xuất: (\d{4}), cao nhất trong các tin có thông tin\.$/, "Sản xuất năm $1, thuộc nhóm xe đời mới nhất trong các xe có thông tin.")
    .replace(/^Năm sản xuất: (\d{4}), thấp hơn mức cao nhất ([\d.]+)\.$/, "Sản xuất năm $1, cũ hơn xe đời mới nhất $2 năm.")
    .replace(/^Số km đã đi: ([\d.]+) km, thấp nhất trong các tin có thông tin\.$/, "Đã đi $1 km, ít nhất trong các xe có thông tin.")
    .replace(/^Số km đã đi: ([\d.]+) km, cao hơn mức thấp nhất ([\d.]+) km\.$/, "Đã đi $1 km, nhiều hơn xe đi ít nhất $2 km.")
    .replace("thấp nhất trong các tin có giá xác định", "thấp nhất trong các xe đã có giá bán")
    .replace("cao hơn tin có giá thấp nhất", "cao hơn xe rẻ nhất")
    .replace("trước các chi phí khác.", "để dự trù các chi phí phát sinh.")
    .replace(/Giá đăng bán/g, "Giá bán")
    .replace(/Người bán khai báo/g, "Theo thông tin người bán,")
    .replace("Tin đăng khai báo hộp số tự động/CVT; có thể cân nhắc khi ưu tiên thao tác lái.", "Hộp số tự động/CVT giúp giảm thao tác chuyển số khi lái xe; cần xác nhận lại với người bán.")
    .replace("Người bán chấp nhận trao đổi phương tiện.", "Bạn có thể đề nghị đổi xe với người bán.")
    .replace("Lịch sử bảo dưỡng và tình trạng kiểm định thực tế", "Hồ sơ bảo dưỡng và kết quả kiểm tra xe thực tế");
}
