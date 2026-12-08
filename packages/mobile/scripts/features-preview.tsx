// Isolated visual QA entry; fixture requests are intercepted by the CDP audit.
import { useState } from "react";
import { registerRootComponent } from "expo";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import ComparisonScreen from "../src/ComparisonScreen";
import ExchangesScreen from "../src/ExchangesScreen";
import type { Listing } from "../src/api";
function Preview() {
  const data = (globalThis as typeof globalThis & { __mobileAudit: { listings: Listing[] } }).__mobileAudit;
  const [selected, setSelected] = useState(data.listings);
  const mode = new URL(globalThis.location.href).searchParams.get("screen");
  return <SafeAreaProvider><SafeAreaView style={{ flex: 1, backgroundColor: "#fff8f5" }}>{mode === "exchange"
    ? <ExchangesScreen token="preview-only" userId={1} requestId="preview-exchange" onOpen={() => undefined} />
    : <ComparisonScreen token={null} selected={selected} onSelect={setSelected} onDetail={() => undefined} />}</SafeAreaView></SafeAreaProvider>;
}
registerRootComponent(Preview);
