import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { request, type Category } from "./api";
import { Action, ErrorNotice, Input, errorMessage, ui } from "./ui";
import { savedSearchFilters, savedSearchLink, type SavedMarketplaceSearch } from "../../shared-code/src/utils/marketplaceSavedSearch";
import type { MarketplaceFilters } from "../../shared-code/src/utils/marketplaceListingFilters";

export default function SavedSearches({ token, filters, categories, provinces, onOpen }: {
  token: string; filters: MarketplaceFilters; categories: Category[];
  provinces: { value: string; label: string }[]; onOpen: (path: string, title: string) => void;
}) {
  const [items, setItems] = useState<SavedMarketplaceSearch[]>([]);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const lock = useRef(false);
  const generation = useRef(0);
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    const captured = generation.current;
    const controller = new AbortController();
    void request<SavedMarketplaceSearch[]>("/marketplace/discovery/saved", token, { signal: controller.signal })
      .then(value => { if (!controller.signal.aborted && captured === generation.current) { setItems(value); setError(""); } })
      .catch(cause => { if (!controller.signal.aborted) setError(errorMessage(cause)); });
    return () => { active.current = false; controller.abort(); };
  }, [token, attempt]);
  const run = async (task: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true; generation.current++; setBusy(true); setError("");
    try { await task(); }
    catch (cause) { if (active.current) setError(errorMessage(cause)); }
    finally { lock.current = false; if (active.current) setBusy(false); }
  };
  const category = categories.find(item => item.slug === filters.category || filters.category === "xe-tai" && item.slug === "xe-thuong-mai");
  return <View style={ui.card}>
    <Text style={ui.heading}>Tìm kiếm đã lưu ({items.length}/20)</Text>
    <Input label="Tên bộ lọc" value={name} onChangeText={setName} maxLength={100} />
    <Action title="Lưu bộ lọc hiện tại" disabled={busy || !name.trim() || items.length >= 20 || Boolean(filters.category && !category)}
      onPress={() => void run(async () => {
        await request("/marketplace/discovery/saved", token, { body: { name: name.trim(),
          filters: savedSearchFilters(filters, category?.id, provinces.find(item => item.value === filters.province)?.label) } });
        const value = await request<SavedMarketplaceSearch[]>("/marketplace/discovery/saved", token);
        if (active.current) { setItems(value); setName(""); }
      })} />
    <ErrorNotice text={error} />
    {error ? <Action title="Tải lại tìm kiếm đã lưu" secondary disabled={busy} onPress={() => setAttempt(value => value + 1)} /> : null}
    {items.map(item => <View key={item.id} style={ui.card}>
      <Action title={item.name} secondary onPress={() => onOpen(savedSearchLink(item, categories), "Tìm kiếm đã lưu")} />
      <Action title={"Xóa bộ lọc " + item.name} secondary disabled={busy}
        onPress={() => void run(async () => {
          await request("/marketplace/discovery/saved/" + item.id, token, { method: "DELETE" });
          if (active.current) setItems(current => current.filter(value => value.id !== item.id));
        })} />
    </View>)}
    {!items.length ? <Text style={ui.muted}>Chưa có bộ lọc đã lưu.</Text> : null}
  </View>;
}
