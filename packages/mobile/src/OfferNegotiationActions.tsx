import { useState } from "react";
import { Alert, Switch, Text, View } from "react-native";
import { marketplaceCounterOffer, marketplaceOfferActions, type MarketplaceOffer } from "../../shared-code/src/utils/marketplaceOfferNegotiation";
import { priceText, request } from "./api";
import { Action, Input, ui } from "./ui";

type Props = {
  offer: MarketplaceOffer;
  viewerId?: number;
  token: string;
  busy: boolean;
  run: (task: () => Promise<unknown>) => Promise<void>;
};

export default function OfferNegotiationActions({ offer, viewerId, token, busy, run }: Props) {
  const [counter, setCounter] = useState(false);
  const [price, setPrice] = useState(String(offer.amount));
  const [deposit, setDeposit] = useState(String(offer.depositAmount));
  const [message, setMessage] = useState("");
  const [accepted, setAccepted] = useState(false);
  const actions = marketplaceOfferActions(offer, viewerId);
  const path = "/marketplace/offers/" + offer.publicId;
  if (!actions.respond && !actions.withdraw) return null;

  const confirm = (title: string, description: string, label: string, action: string, body?: object) =>
    Alert.alert(title, description, [
      { text: "Quay lại", style: "cancel" },
      { text: label, onPress: () => void run(() => request(path + "/" + action, token, { method: "POST", body })) },
    ]);

  return <>
    {actions.respond && <>
      <Action title="Chấp nhận đề nghị mua" disabled={busy} onPress={() => confirm(
        "Chấp nhận giá đề nghị?", "Hoàn lại toàn bộ số tiền đã trả nếu hai bên thống nhất hủy giao dịch.", "Chấp nhận", "accept", { policyAccepted: true },
      )} />
      <Action title={counter ? "Đóng đề nghị lại" : "Đề nghị giá khác"} secondary disabled={busy} onPress={() => setCounter(value => !value)} />
      <Action title="Từ chối đề nghị" secondary disabled={busy} onPress={() => confirm(
        "Từ chối đề nghị đang chờ?", "Bạn có thể tiếp tục xem các đề nghị khác.", "Từ chối", "reject",
      )} />
    </>}
    {actions.withdraw && <Action title="Rút đề nghị" secondary disabled={busy} onPress={() => confirm(
      "Rút đề nghị đang chờ?", "Đề nghị này sẽ ngừng chờ phản hồi.", "Rút đề nghị", "withdraw",
    )} />}
    {actions.respond && counter && <View style={ui.card}>
      <Input label="Giá đề nghị (₫)" value={price} onChangeText={setPrice} maxLength={15} keyboardType="number-pad" />
      <Input label="Tiền cọc (₫)" value={deposit} onChangeText={setDeposit} maxLength={15} keyboardType="number-pad" />
      {!!offer.exchangeListingPublicId && <Text style={ui.muted}>Giữ nguyên định giá xe trao đổi {priceText(offer.exchangeValue || 0)}.</Text>}
      <Input label="Lời nhắn" value={message} onChangeText={setMessage} maxLength={2000} multiline />
      <View style={ui.wrap}>
        <Switch accessibilityLabel="Đồng ý chính sách hoàn tiền khi hai bên thống nhất hủy" value={accepted} onValueChange={setAccepted} />
        <Text style={ui.muted}>Đồng ý hoàn toàn bộ tiền đã trả nếu hai bên thống nhất hủy.</Text>
      </View>
      <Action title="Gửi đề nghị lại" disabled={!accepted || busy} onPress={() => void run(async () => {
        await request(path + "/counter", token, { body: marketplaceCounterOffer(offer, price, deposit, message) });
        setCounter(false);
      })} />
    </View>}
  </>;
}
