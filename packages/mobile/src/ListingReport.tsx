import { useRef, useState } from "react";
import { Alert, Modal } from "react-native";
import { listingReportEvidenceUrl, listingReportReasonLabels, type ListingReportResult } from "../../shared-code/src/utils/marketplaceListingReport";
import { request } from "./api";
import { Action, Choices, ErrorNotice, Input, Screen, errorMessage } from "./ui";

type Props = { id: string; token: string; open: boolean; onClose: () => void; onViewReports?: (id?: number) => void };

export default function ListingReport({ id, token, open, onClose, onViewReports }: Props) {
  const [reason, setReason] = useState("WRONG_INFORMATION");
  const [details, setDetails] = useState("");
  const [evidence, setEvidence] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const locked = useRef(false);
  const submit = async () => {
    if (locked.current) return;
    setError("");
    if (details.trim().length < 10) { setError("Mô tả chi tiết cần ít nhất 10 ký tự."); return; }
    const evidenceUrl = listingReportEvidenceUrl(evidence.trim());
    if (evidence.trim() && !evidenceUrl) { setError("Nhập liên kết bằng chứng HTTP hoặc HTTPS hợp lệ."); return; }
    locked.current = true;
    setBusy(true);
    try {
      const outcome = await request<ListingReportResult>("/marketplace/listings/" + id + "/report", token, {
        body: { reasonCode: reason, details: details.trim(), evidenceUrl: evidenceUrl || undefined },
      });
      setDetails(""); setEvidence("");
      onClose();
      if (onViewReports) {
        Alert.alert(outcome.duplicate ? "Bạn đã báo cáo tin này" : "Đã gửi báo cáo", undefined, [
          { text: "Đóng", style: "cancel" },
          { text: "Xem báo cáo", onPress: () => onViewReports(outcome.reportId) },
        ]);
      } else {
        Alert.alert(outcome.duplicate ? "Bạn đã báo cáo tin này" : "Đã gửi báo cáo");
      }
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };
  return <Modal visible={open} animationType="slide" onRequestClose={() => { if (!busy) onClose(); }}>
    <Screen title="Báo cáo tin đăng">
      <Choices label="Lý do báo cáo" value={reason} onChange={setReason}
        options={Object.entries(listingReportReasonLabels).map(([value, label]) => ({ value, label }))} />
      <Input label="Chi tiết" value={details} onChangeText={setDetails} multiline maxLength={2000} editable={!busy} />
      <Input label="Liên kết bằng chứng (không bắt buộc)" value={evidence} onChangeText={setEvidence} maxLength={1000} autoCapitalize="none" editable={!busy} />
      <ErrorNotice text={error} />
      <Action title="Gửi báo cáo" disabled={busy} onPress={() => void submit()} />
      <Action title="Đóng báo cáo" secondary disabled={busy} onPress={onClose} />
    </Screen>
  </Modal>;
}
