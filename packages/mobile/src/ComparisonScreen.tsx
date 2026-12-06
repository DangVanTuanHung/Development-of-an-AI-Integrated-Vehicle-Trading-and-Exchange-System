import { useEffect, useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { Category, Listing, priceText, request } from "./api";
import { Action, Choices, ErrorNotice, Input, Loading, Screen, errorMessage, ui } from "./ui";
import { ComparisonTable, RecommendationCard, SelectedVehicle, VehiclePhoto } from "./ComparisonPresentation";
import { recommendFromFacts } from "../../shared-code/src/utils/comparisonInsights";

export default function ComparisonScreen({ token, selected, onSelect, onDetail }: { token: string | null; selected: Listing[]; onSelect: (items: Listing[]) => void; onDetail: (id: string) => void }) {
  const [chooser, setChooser] = useState(false);
  const [available, setAvailable] = useState<Listing[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [error, setError] = useState("");
  const [comparison, setComparison] = useState<{ listings: Listing[] } | null>(null);
  const [budget, setBudget] = useState("");
  const [priority, setPriority] = useState("BALANCED");
  const [retry, setRetry] = useState(0);
  const key = selected.map(item => item.publicId).join(",");
  useEffect(() => { void request<Category[]>("/marketplace/categories", token).then(value => setCategories(Array.isArray(value) ? value : [])).catch(() => undefined); }, [token]);
  useEffect(() => {
    const controller = new AbortController(); setComparison(null); setError(""); setLoading(false);
    if (selected.length < 2) return;
    setLoading(true);
    void request<Listing[]>("/marketplace/discovery/compare?ids=" + encodeURIComponent(key), token, { signal: controller.signal })
      .then(value => { if (!controller.signal.aborted) setComparison({ listings: value }); })
      .catch(cause => { if (!controller.signal.aborted) setError(errorMessage(cause)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [key, token, retry]);
  useEffect(() => {
    if (!chooser) return; let active = true; setChoosing(true); setError("");
    void request<Listing[]>("/marketplace/listings", token).then(items => { if (active) setAvailable(items); })
      .catch(cause => { if (active) setError(errorMessage(cause)); }).finally(() => { if (active) setChoosing(false); });
    return () => { active = false; };
  }, [chooser, token, retry]);
  const items = comparison?.listings || selected;
  const recommendation = recommendFromFacts(items, budget && Number(budget) > 0 ? Number(budget) : undefined, priority, categories);
  const choices = available.filter(item => !selected.some(value => value.publicId === item.publicId) && (item.title + " " + item.province).toLocaleLowerCase("vi").includes(search.toLocaleLowerCase("vi")));
  return <Screen title="So sánh xe" subtitle="Chọn 2–3 xe để đối chiếu thông số, giá và ngân sách.">
    <Action title={"Thêm xe (" + selected.length + "/3)"} onPress={() => setChooser(true)} disabled={selected.length >= 3} />
    {items.map((item, index) => <SelectedVehicle key={item.publicId} item={item} index={index} recommended={item.publicId === recommendation.publicId} disabled={loading} onRemove={() => onSelect(selected.filter(value => value.publicId !== item.publicId))} onDetail={() => onDetail(item.publicId)} />)}
    <ErrorNotice text={error} />{error ? <Action title="Thử tải lại" secondary onPress={() => setRetry(value => value + 1)} /> : null}
    {loading ? <Loading text="Đang đối chiếu thông tin xe..." /> : null}
    {items.length >= 2 ? <>
      <ComparisonTable items={items} categories={categories} />
      <Text style={ui.heading}>Chọn theo ngân sách và ưu tiên</Text>
      <Input label="Ngân sách (VND, không bắt buộc)" value={budget} onChangeText={setBudget} keyboardType="numeric" />
      <Choices label="Ưu tiên" value={priority} onChange={setPriority} options={[{ value: "BALANCED", label: "Cân bằng" }, { value: "PRICE", label: "Giá thấp" }, { value: "MILEAGE", label: "Đi ít" }, { value: "YEAR", label: "Đời mới" }, { value: "RANGE", label: "Đi xa" }]} />
      <RecommendationCard recommendation={recommendation} items={items} aiUsed={false} onDetail={onDetail} />
    </> : <Text style={ui.muted}>Thêm ít nhất 2 xe để xem bảng so sánh và kết luận theo nhu cầu.</Text>}
    <Modal visible={chooser} animationType="slide" onRequestClose={() => setChooser(false)}><Screen title="Chọn xe để so sánh">
      <Action title="Đóng" secondary onPress={() => setChooser(false)} /><Input label="Tìm xe" value={search} onChangeText={setSearch} /><ErrorNotice text={error} />
      {choosing ? <Loading /> : null}{choices.map(item => <Pressable key={item.publicId} accessibilityLabel={"Chọn " + item.title} style={[ui.card, { flexDirection: "row", gap: 12, alignItems: "center" }]} onPress={() => { if (selected.length < 3) onSelect([...selected, item]); setChooser(false); }}><VehiclePhoto item={item} small /><View style={{ flex: 1 }}><Text style={ui.text}>{item.title}</Text><Text style={ui.price}>{priceText(item.price)}</Text><Text style={ui.muted}>{item.province}</Text></View></Pressable>)}
      {!choosing && !choices.length ? <Text style={ui.muted}>Không có xe phù hợp để thêm.</Text> : null}{error ? <Action title="Thử tải danh sách xe" onPress={() => setRetry(value => value + 1)} /> : null}
    </Screen></Modal>
  </Screen>;
}
