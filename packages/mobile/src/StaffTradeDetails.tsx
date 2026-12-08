import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import type { MarketplaceTradeDetail } from "../../shared-code/src/utils/marketplaceTradeDetail";
import { request } from "./api";
import TradeDetailHistory from "./TradeDetailHistory";
import TradeEvidenceFiles from "./TradeEvidenceFiles";
import { Action, ErrorNotice, errorMessage, ui } from "./ui";

export default function StaffTradeDetails({ id, token }: { id: string; token: string }) {
  const [trade, setTrade] = useState<MarketplaceTradeDetail | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setTrade(null);
    setError("");
    void request<MarketplaceTradeDetail>("/marketplace/transactions/" + encodeURIComponent(id), token, { signal: controller.signal })
      .then(value => { if (!controller.signal.aborted) setTrade(value); })
      .catch(cause => { if (!controller.signal.aborted) setError(errorMessage(cause)); });
    return () => controller.abort();
  }, [id, token, retry]);

  if (error) return <View style={ui.card}><ErrorNotice text={error} />
    <Action title="Thử lại" secondary onPress={() => setRetry(value => value + 1)} /></View>;
  if (!trade) return <Text style={ui.muted}>Đang tải hồ sơ giao dịch...</Text>;
  return <>
    <TradeEvidenceFiles transactionId={trade.publicId} files={trade.evidence ?? []} token={token} />
    <TradeDetailHistory trade={trade} />
  </>;
}
