import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { priceText, request } from "./api";
import { Action, Choices, ErrorNotice, Loading, Screen, errorMessage, ui } from "./ui";

type Trade = { publicId: string; transactionNumber: string; listingTitle: string; exchangeValue: number; payableAmount: number; status: string };
type Offer = { publicId: string; listingPublicId: string; listingTitle: string; amount: number; status: string };
const statuses: Record<string, string> = {
  PENDING: "Chờ phản hồi", ACCEPTED: "Đã chấp nhận", REJECTED: "Đã từ chối", COUNTERED: "Đã thương lượng",
  DEPOSIT_PENDING: "Chờ đặt cọc", DEPOSIT_PAID: "Đã đặt cọc", FINAL_PAYMENT_PENDING: "Chờ thanh toán còn lại",
  FULLY_PAID: "Đã thanh toán", HANDOVER_PENDING: "Chờ bàn giao", COMPLETED: "Hoàn tất",
  DISPUTED: "Đang tranh chấp", CANCELLED: "Đã hủy", REFUNDED: "Đã hoàn tiền",
};

export default function DealsScreen({ token, onOpen, onListing }: { token: string; onOpen: (path: string) => void; onListing: (id: string) => void }) {
  const [trades, setTrades] = useState<Trade[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [filter, setFilter] = useState("all");
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    Promise.all([
      request<Trade[]>("/marketplace/transactions/mine", token, { signal: controller.signal }),
      request<Offer[]>("/marketplace/offers/mine", token, { signal: controller.signal }),
    ]).then(([transactions, purchases]) => {
      if (!controller.signal.aborted) { setTrades(transactions); setOffers(purchases); }
    }).catch(cause => {
      if (!controller.signal.aborted) setError(errorMessage(cause));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [token, attempt]);
  const visible = trades.filter(trade => filter === "all" || (filter === "exchange") === (Number(trade.exchangeValue) > 0));
  return <Screen title="Giao dịch" subtitle="Theo dõi đề nghị, đặt cọc và bàn giao.">
    <Action title="Làm mới" secondary disabled={loading} onPress={() => setAttempt(value => value + 1)} />
    <ErrorNotice text={error} />
    {loading && <Loading />}
    <Choices label="Loại giao dịch" value={filter} onChange={setFilter} options={[
      { label: "Tất cả", value: "all" }, { label: "Mua bán", value: "sale" }, { label: "Trao đổi xe", value: "exchange" },
    ]} />
    {visible.map(trade => <View style={ui.card} key={trade.publicId}>
      <Text style={ui.heading}>{trade.listingTitle}</Text>
      <Text style={ui.muted}>{trade.transactionNumber} · {statuses[trade.status] || trade.status}</Text>
      <Text style={ui.price}>{priceText(trade.payableAmount)}</Text>
      <Action title="Chi tiết và thanh toán" onPress={() => onOpen(`/deals/${trade.publicId}`)} />
    </View>)}
    {!loading && !error && !visible.length && <Text style={ui.muted}>Không có giao dịch phù hợp.</Text>}
    <Text style={ui.heading}>Đề nghị của bạn</Text>
    {offers.map(offer => <View style={ui.card} key={offer.publicId}>
      <Text style={ui.heading}>{offer.listingTitle}</Text>
      <Text style={ui.muted}>{statuses[offer.status] || offer.status}</Text>
      <Text style={ui.price}>{priceText(offer.amount)}</Text>
      <Action title="Xem tin xe" secondary onPress={() => onListing(offer.listingPublicId)} />
    </View>)}
    <Action title="Quản lý đề nghị trên Web" secondary onPress={() => onOpen("/deals")} />
  </Screen>;
}
