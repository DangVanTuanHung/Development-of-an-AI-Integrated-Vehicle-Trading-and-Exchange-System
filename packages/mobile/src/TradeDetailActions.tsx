import { useState } from "react";
import { Alert, Text, View } from "react-native";
import { tradeLifecycleActions, tradeRefundLabel, type MarketplaceTradeDetail } from "../../shared-code/src/utils/marketplaceTradeDetail";
import { priceText } from "./api";
import { Action, Input, ui } from "./ui";

type Props = {
  trade: MarketplaceTradeDetail;
  viewerId?: number;
  busy: boolean;
  mutate: (path: string, body?: object) => Promise<boolean>;
};

export default function TradeDetailActions({ trade, viewerId, busy, mutate }: Props) {
  const [operation, setOperation] = useState<"cancel" | "dispute" | null>(null);
  const [note, setNote] = useState("");
  const [references, setReferences] = useState<Record<string, string>>({});
  const actions = tradeLifecycleActions(trade, viewerId);
  const confirm = (question: string, path: string) => Alert.alert(question, undefined, [
    { text: "Quay lại", style: "cancel" },
    { text: "Xác nhận", onPress: () => void mutate(path) },
  ]);
  const begin = (next: "cancel" | "dispute") => {
    setOperation(next);
    setNote("");
  };
  const sendNote = async () => {
    const path = operation === "cancel" ? "/cancellation/request" : "/disputes";
    if (await mutate(path, { note: note.trim() })) {
      setOperation(null);
      setNote("");
    }
  };

  return <>
    {trade.status === "CANCELLATION_REQUESTED" && trade.cancellationReason && <Text style={ui.text}>Lý do yêu cầu hủy — {trade.cancellationReason}</Text>}
    {actions.requestCancellation && <Action title="Yêu cầu hủy" secondary disabled={busy} onPress={() => begin("cancel")} />}
    {actions.openDispute && <Action title="Mở tranh chấp" secondary disabled={busy} onPress={() => begin("dispute")} />}
    {actions.respondCancellation && <>
      <Action title="Đồng ý hủy" disabled={busy} onPress={() => confirm("Đồng ý hủy và hoàn toàn bộ số tiền đã nhận?", "/cancellation/approve")} />
      <Action title="Từ chối hủy" secondary disabled={busy} onPress={() => confirm("Từ chối hủy và tiếp tục giao dịch?", "/cancellation/reject")} />
    </>}
    {actions.withdrawCancellation && <Action title="Rút yêu cầu hủy" secondary disabled={busy} onPress={() => confirm("Rút yêu cầu hủy giao dịch?", "/cancellation/withdraw")} />}
    {((operation === "cancel" && actions.requestCancellation) || (operation === "dispute" && actions.openDispute)) && <View style={ui.card}>
      <Input label={operation === "cancel" ? "Lý do đề nghị hủy" : "Mô tả tranh chấp"} multiline maxLength={2000} value={note} onChangeText={setNote} />
      <Action title={operation === "cancel" ? "Gửi yêu cầu hủy" : "Gửi tranh chấp"} disabled={busy || !note.trim()} onPress={() => void sendNote()} />
      <Action title="Quay lại" secondary disabled={busy} onPress={() => setOperation(null)} />
    </View>}
    {trade.refunds.length > 0 && <Text style={ui.heading}>Khoản hoàn tiền</Text>}
    {trade.refunds.map(refund => {
      const reference = references[refund.publicId] || "";
      const path = "/refunds/" + refund.publicId;
      return <View key={refund.publicId} style={ui.card}>
        <Text style={ui.label}>{priceText(refund.amount)} · {tradeRefundLabel(refund.status)}</Text>
        <Text style={ui.muted}>Thanh toán {refund.paymentReference}</Text>
        {refund.transferReference && <Text style={ui.text}>Mã chuyển hoàn — {refund.transferReference}</Text>}
        {refund.reason && <Text style={ui.text}>{refund.reason}</Text>}
        {actions.sendRefund && refund.status === "APPROVED" && <>
          <Input label="Mã chuyển hoàn" value={reference} maxLength={160}
            onChangeText={value => setReferences(current => ({ ...current, [refund.publicId]: value }))} />
          <Action title="Báo đã gửi tiền hoàn" disabled={busy || !reference.trim()} onPress={() => void mutate(path + "/sent", { reference: reference.trim() })} />
        </>}
        {actions.receiveRefund && refund.status === "PROCESSING" &&
          <Action title="Xác nhận đã nhận tiền hoàn" disabled={busy} onPress={() => confirm("Bạn đã thực nhận khoản tiền hoàn này?", path + "/received")} />}
      </View>;
    })}
  </>;
}
