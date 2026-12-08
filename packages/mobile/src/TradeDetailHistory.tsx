import { Text, View } from "react-native";
import { tradeDisputeLabel, tradeEventLabel, type MarketplaceTradeDetail } from "../../shared-code/src/utils/marketplaceTradeDetail";
import { marketplaceTransactionStatusLabel } from "../../shared-code/src/utils/marketplaceStatus";
import { ui } from "./ui";

export default function TradeDetailHistory({ trade }: { trade: MarketplaceTradeDetail }) {
  return <>
    <Text style={ui.heading}>Lịch sử giao dịch</Text>
    {!trade.history.length && <Text style={ui.muted}>Chưa có sự kiện giao dịch.</Text>}
    {trade.history.map(event => <View key={event.id} style={ui.card}>
      <Text style={ui.label}>{tradeEventLabel(event.type)}</Text>
      <Text style={ui.muted}>{event.actor || "Hệ thống"} · {new Date(event.createdAt).toLocaleString("vi-VN")}</Text>
      {event.fromStatus !== event.toStatus && <Text style={ui.text}>{marketplaceTransactionStatusLabel(event.toStatus)}</Text>}
      {event.note && <Text style={ui.text}>{event.note}</Text>}
    </View>)}
    {trade.disputes.length > 0 && <Text style={ui.heading}>Tranh chấp</Text>}
    {trade.disputes.map(dispute => <View key={dispute.publicId} style={ui.card}>
      <Text style={ui.label}>{tradeDisputeLabel(dispute.status)}</Text>
      <Text style={ui.text}>{dispute.description}</Text>
      {dispute.resolution && <Text style={ui.text}>Kết quả xử lý — {dispute.resolution}</Text>}
    </View>)}
  </>;
}
