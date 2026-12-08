import { useState } from "react";
import { Alert, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { handoverActions, type HandoverFields } from "../../shared-code/src/utils/marketplaceHandover";
import { request, uploadForm } from "./api";
import { Action, Input, ui } from "./ui";

type Props = {
  transaction: HandoverFields & { publicId: string; status: string };
  buyer: boolean;
  busy: boolean;
  token: string;
  run: (task: () => Promise<unknown>) => Promise<void>;
};

function parseHandoverDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(value.trim());
  if (match) {
    const [year, month, day, hour, minute] = match.slice(1).map(Number);
    const local = new Date(year, month - 1, day, hour, minute);
    if (local.getFullYear() === year && local.getMonth() === month - 1 && local.getDate() === day
      && local.getHours() === hour && local.getMinutes() === minute && local.getTime() > Date.now()) return local.toISOString();
  }
  throw new Error("Nhập thời điểm trong tương lai theo dạng YYYY-MM-DD HH:mm.");
}

export default function HandoverPanel({ transaction, buyer, busy, token, run }: Props) {
  const [editing, setEditing] = useState(false);
  const [scheduledAt, setScheduledAt] = useState("");
  const [location, setLocation] = useState("");
  const [note, setNote] = useState("");
  const actions = handoverActions(transaction, transaction.status, buyer);
  const revision = transaction.handoverRevision;
  if (revision === undefined || (!actions.available && !transaction.handoverAt)) return null;

  const root = "/marketplace/transactions/" + transaction.publicId;
  const send = (action: string) => request(root + "/handover/" + action, token, { body: { revision } });
  const propose = () => void run(async () => {
    if (!location.trim()) throw new Error("Nhập địa điểm bàn giao.");
    await request(root + "/handover/plan", token, {
      body: { revision, scheduledAt: parseHandoverDate(scheduledAt), location: location.trim(), note: note.trim() || undefined },
    });
    setEditing(false);
  });
  const addEvidence = () => void run(async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.9 });
    if (result.canceled) return;
    const asset = result.assets[0];
    const form = await uploadForm({ uri: asset.uri, fileName: asset.fileName, mimeType: asset.mimeType });
    await request(root + "/evidence", token, { form });
  });
  return <View style={ui.card}>
    <Text style={ui.heading}>Bàn giao xe</Text>
    {transaction.handoverAt ? <>
      <Text style={ui.text}>{new Date(transaction.handoverAt).toLocaleString("vi-VN") + " · " + transaction.handoverLocation}</Text>
      {transaction.handoverNote ? <Text style={ui.text}>{transaction.handoverNote}</Text> : null}
      <Text style={ui.muted}>{actions.bothAgreed ? "Hai bên đã đồng ý lịch" : "Đang chờ hai bên đồng ý lịch"}</Text>
      <Text style={ui.muted}>{(transaction.handoverEvidenceCount ?? 0) + " tệp bằng chứng"}</Text>
    </> : <Text style={ui.muted}>Chưa có lịch bàn giao.</Text>}
    {actions.confirmed ? <Text style={ui.text}>Bạn đã xác nhận bàn giao.</Text> : null}
    {actions.canPropose ? <Action secondary disabled={busy} title={editing ? "Đóng đề xuất" : transaction.handoverAt ? "Đề xuất lịch khác" : "Đề xuất lịch bàn giao"} onPress={() => setEditing(value => !value)} /> : null}
    {editing && actions.canPropose ? <>
      <Input label="Ngày giờ bàn giao theo giờ máy (YYYY-MM-DD HH:mm)" value={scheduledAt} onChangeText={setScheduledAt} />
      <Input label="Địa điểm bàn giao" value={location} onChangeText={setLocation} maxLength={500} />
      <Input label="Ghi chú" value={note} onChangeText={setNote} maxLength={2000} />
      <Action title="Gửi đề xuất lịch" disabled={busy} onPress={propose} />
    </> : null}
    {actions.canAgree ? <Action title="Đồng ý lịch" disabled={busy} onPress={() => void run(() => send("agree"))} /> : null}
    {actions.available && (transaction.handoverEvidenceCount ?? 0) < 8 ? <Action title="Thêm ảnh bàn giao" secondary disabled={busy} onPress={addEvidence} /> : null}
    {actions.canConfirm ? <Action title={buyer ? "Xác nhận đã nhận xe" : "Xác nhận đã giao xe"} tone="success" disabled={busy} onPress={() => Alert.alert(
      "Xác nhận bàn giao?",
      buyer ? "Xác nhận sau khi bạn đã nhận xe và giấy tờ." : "Xác nhận sau khi bạn đã giao xe và giấy tờ.",
      [{ text: "Quay lại", style: "cancel" }, { text: "Xác nhận bàn giao", onPress: () => void run(() => send("confirm")) }],
    )} /> : null}
  </View>;
}
