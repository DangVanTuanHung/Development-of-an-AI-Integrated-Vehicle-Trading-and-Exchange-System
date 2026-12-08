import { useRef, useState } from "react";
import { Platform, Text, View } from "react-native";
import { fetch as expoFetch } from "expo/fetch";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import type { TradeEvidence } from "../../shared-code/src/utils/marketplaceTradeDetail";
import { webOrigin } from "./api";
import { Action, ErrorNotice, errorMessage, ui } from "./ui";

const extensions: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

export default function TradeEvidenceFiles({ transactionId, files, token }: { transactionId: string; files: TradeEvidence[]; token: string }) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const locked = useRef(false);
  const open = async (item: TradeEvidence) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(item.publicId);
    setError("");
    try {
      const url = webOrigin + "/api/v1/marketplace/transactions/" + encodeURIComponent(transactionId) + "/evidence/" + encodeURIComponent(item.publicId);
      const headers = { Authorization: "Bearer " + token };
      if (Platform.OS === "web") {
        const response = await expoFetch(url, { headers, redirect: "error" });
        if (!response.ok) throw new Error("Không thể tải tệp bằng chứng.");
        const objectUrl = URL.createObjectURL(await response.blob());
        const link = document.createElement("a");
        link.href = objectUrl;
        link.download = item.fileName;
        link.click();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
        return;
      }
      if (!FileSystem.cacheDirectory || !(await Sharing.isAvailableAsync())) throw new Error("Thiết bị chưa hỗ trợ mở tệp này.");
      const temp = FileSystem.cacheDirectory + "deal-" + encodeURIComponent(item.publicId) + "." + (extensions[item.mimeType] || "bin");
      try {
        const response = await FileSystem.downloadAsync(url, temp, { headers });
        if (response.status !== 200) throw new Error("Không thể tải tệp bằng chứng.");
        await Sharing.shareAsync(temp, { mimeType: item.mimeType, dialogTitle: item.fileName });
      } finally {
        await FileSystem.deleteAsync(temp, { idempotent: true });
      }
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy("");
      locked.current = false;
    }
  };

  return <View style={ui.card}>
    <Text style={ui.heading}>Bằng chứng giao dịch</Text>
    <ErrorNotice text={error} />
    {!files.length && <Text style={ui.muted}>Chưa có tệp bằng chứng.</Text>}
    {files.map(file => <Action key={file.publicId} title={busy === file.publicId ? "Đang tải tệp" : "Mở " + file.fileName} secondary disabled={!!busy} onPress={() => void open(file)} />)}
  </View>;
}
