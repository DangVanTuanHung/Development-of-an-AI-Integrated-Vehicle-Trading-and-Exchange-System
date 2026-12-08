import { useEffect, useRef, useState } from "react";
import { Text } from "react-native";
import * as ImagePicker from "expo-image-picker";
import type { MarketplaceTradeDetail } from "../../shared-code/src/utils/marketplaceTradeDetail";
import { marketplaceTransactionStatusLabel } from "../../shared-code/src/utils/marketplaceStatus";
import { request, uploadForm } from "./api";
import { Action, ErrorNotice, Loading, Screen, errorMessage, ui } from "./ui";
import TradeDetailActions from "./TradeDetailActions";
import TradeDetailHistory from "./TradeDetailHistory";
import TradeEvidenceFiles from "./TradeEvidenceFiles";

export default function TradeDetailScreen({ id, token, viewerId }: { id: string; token: string; viewerId?: number }) {
  const path = "/marketplace/transactions/" + encodeURIComponent(id);
  const [detail, setDetail] = useState<MarketplaceTradeDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const locked = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    void request<MarketplaceTradeDetail>(path, token, { signal: controller.signal }).then(value => {
      if (!controller.signal.aborted) setDetail(value);
    }).catch(cause => {
      if (!controller.signal.aborted) setError(errorMessage(cause));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [path, token, reload]);

  const run = async (task: () => Promise<void>) => {
    if (locked.current || loading) return false;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      await task();
      return true;
    } catch (cause) {
      setError(errorMessage(cause));
      return false;
    } finally {
      setBusy(false);
      locked.current = false;
    }
  };

  const mutate = (action: string, body?: object) => run(async () => {
    setDetail(await request<MarketplaceTradeDetail>(path + action, token, { method: "POST", body }));
  });
  const addEvidence = () => void run(async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.9 });
    if (result.canceled) return;
    const asset = result.assets[0];
    await request(path + "/evidence", token, { form: await uploadForm({
      uri: asset.uri, fileName: asset.fileName, mimeType: asset.mimeType, file: asset.file,
    }) });
    setReload(value => value + 1);
  });

  return <Screen title={detail?.transactionNumber || "Chi tiết giao dịch"} subtitle={detail?.listingTitle}>
    <Action title="Làm mới chi tiết" secondary disabled={loading || busy} onPress={() => setReload(value => value + 1)} />
    <ErrorNotice text={error} />
    {loading && <Loading text="Đang tải chi tiết giao dịch..." />}
    {detail && <>
      <Text style={ui.label}>{marketplaceTransactionStatusLabel(detail.status)}</Text>
      <TradeDetailActions trade={detail} viewerId={viewerId} busy={busy || loading} mutate={mutate} />
      <TradeEvidenceFiles transactionId={detail.publicId} files={detail.evidence ?? []} token={token} />
      {detail.status === "DISPUTED" && (detail.buyerId === viewerId || detail.sellerId === viewerId) && (detail.evidence?.length ?? 0) < 8 &&
        <Action title="Bổ sung ảnh tranh chấp" secondary disabled={busy || loading} onPress={addEvidence} />}
      <TradeDetailHistory trade={detail} />
    </>}
  </Screen>;
}
