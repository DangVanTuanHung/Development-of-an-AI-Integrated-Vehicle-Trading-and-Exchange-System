import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import type { ListingManagementStatistics } from "../../shared-code/src/utils/marketplaceListingManagement";
import { priceText, request } from "./api";
import { Action, ErrorNotice, ui } from "./ui";

export default function ListingStatistics({ id, token }: { id: string; token: string }) {
  const [data, setData] = useState<ListingManagementStatistics | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [limit, setLimit] = useState(5);
  useEffect(() => {
    const controller = new AbortController();
    setData(null); setError("");
    void request<ListingManagementStatistics>("/marketplace/listings/" + id + "/statistics", token, { signal: controller.signal })
      .then(value => { if (!controller.signal.aborted) setData(value); })
      .catch(() => { if (!controller.signal.aborted) setError("Không tải được thống kê tin đăng."); });
    return () => controller.abort();
  }, [id, token, retry]);
  return <View style={ui.card}>
    <Text style={ui.heading}>Thống kê tin đăng</Text>
    <ErrorNotice text={error} />
    {error && <Action title="Thử lại thống kê" secondary onPress={() => setRetry(value => value + 1)} />}
    {!data && !error && <Text style={ui.muted}>Đang tải thống kê...</Text>}
    {data && <>
      <Text style={ui.text}>{data.viewCount} lượt xem · {data.favoriteCount} yêu thích</Text>
      <Text style={ui.text}>{data.contactCount} liên hệ · {data.offerCount} đề nghị</Text>
      {data.expiresAt && <Text style={ui.muted}>Hạn hiển thị · {new Date(data.expiresAt).toLocaleString("vi-VN")}</Text>}
      <Text style={ui.label}>Lịch sử giá</Text>
      {data.priceHistory.slice(0, limit).map((change, index) => <Text key={change.createdAt + index} style={ui.text}>
        {new Date(change.createdAt).toLocaleDateString("vi-VN")} · {change.previousPrice != null ? priceText(change.previousPrice) + " → " : ""}{priceText(change.price)}
      </Text>)}
      {!data.priceHistory.length && <Text style={ui.muted}>Chưa có lịch sử giá.</Text>}
      {data.priceHistory.length > limit && <Action title="Xem thêm thay đổi giá" secondary onPress={() => setLimit(value => value + 5)} />}
    </>}
  </View>;
}
