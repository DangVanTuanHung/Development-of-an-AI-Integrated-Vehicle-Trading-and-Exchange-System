import { useState } from "react";
import { Alert } from "react-native";
import { tradePaymentActions, type TradePaymentFields } from "../../shared-code/src/utils/marketplaceTradePayment";
import { Action, Input } from "./ui";

type Props = {
  transaction: TradePaymentFields & { publicId: string };
  viewerId: number;
  busy: boolean;
  act: (path: string, body?: unknown) => Promise<void>;
};

export default function TradePaymentActions({ transaction, viewerId, busy, act }: Props) {
  const [reference, setReference] = useState("");
  const actions = tradePaymentActions(transaction, viewerId);
  const cash = transaction.paymentProvider === "CASH_ON_DELIVERY";
  const payment = "/marketplace/payments/" + transaction.paymentPublicId;
  const create = (stage: string, provider: string) => void act(
    "/marketplace/transactions/" + transaction.publicId + "/payments", { stage, provider },
  );

  return <>
    {actions.createDeposit ? <Action title="Chọn chuyển khoản tiền cọc" disabled={busy} onPress={() => create("DEPOSIT", "BANK_TRANSFER")} /> : null}
    {actions.createFinal ? <Action title="Thanh toán phần còn lại" disabled={busy} onPress={() => create("FINAL", "BANK_TRANSFER")} /> : null}
    {actions.createCash ? <Action title="Chọn tiền mặt khi nhận xe" secondary disabled={busy} onPress={() => create("FINAL", "CASH_ON_DELIVERY")} /> : null}
    {actions.markSent ? <>
      <Input label={cash ? "Mã biên nhận tiền mặt" : "Mã giao dịch chuyển khoản"} value={reference} onChangeText={setReference} maxLength={160} />
      <Action title={cash ? "Báo đã giao tiền" : "Báo đã chuyển khoản"} disabled={busy || !reference.trim()}
        onPress={() => void act(payment + "/sent", { reference: reference.trim() })} />
    </> : null}
    {actions.cancel ? <Action title="Hủy yêu cầu thanh toán" secondary disabled={busy} onPress={() => void act(payment + "/cancel")} /> : null}
    {actions.confirm ? <Action title={cash ? "Xác nhận đã nhận tiền mặt" : "Xác nhận đã nhận chuyển khoản"} tone="success" disabled={busy}
      onPress={() => Alert.alert("Xác nhận đã nhận tiền?", "Chỉ xác nhận sau khi đã đối chiếu khoản tiền thực nhận.", [
        { text: "Quay lại", style: "cancel" },
        { text: "Đã nhận tiền", onPress: () => void act(payment + "/confirm") },
      ])} /> : null}
  </>;
}
