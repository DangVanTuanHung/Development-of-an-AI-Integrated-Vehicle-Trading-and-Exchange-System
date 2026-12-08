import { useEffect, useRef, useState } from "react";
import { Text } from "react-native";
import type { MarketplaceTradeDetail } from "../../shared-code/src/utils/marketplaceTradeDetail";
import { marketplaceTransactionStatusLabel } from "../../shared-code/src/utils/marketplaceStatus";
import { request } from "./api";
import { Action, ErrorNotice, Loading, Screen, errorMessage, ui } from "./ui";
import TradeDetailActions from "./TradeDetailActions";
import TradeDetailHistory from "./TradeDetailHistory";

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

  const mutate = async (action: string, body?: object) => {
    if (locked.current || loading) return false;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      setDetail(await request<MarketplaceTradeDetail>(path + action, token, { method: "POST", body }));
      return true;
    } catch (cause) {
      setError(errorMessage(cause));
      return false;
    } finally {
      setBusy(false);
      locked.current = false;
    }
  };

  return <Screen title={detail?.transactionNumber || "Chi tiết giao dịch"} subtitle={detail?.listingTitle}>
    <Action title="Làm mới chi tiết" secondary disabled={loading || busy} onPress={() => setReload(value => value + 1)} />
    <ErrorNotice text={error} />
    {loading && <Loading text="Đang tải chi tiết giao dịch..." />}
    {detail && <>
      <Text style={ui.label}>{marketplaceTransactionStatusLabel(detail.status)}</Text>
      <TradeDetailActions trade={detail} viewerId={viewerId} busy={busy || loading} mutate={mutate} />
      <TradeDetailHistory trade={detail} />
    </>}
  </Screen>;
}
