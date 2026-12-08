import { useEffect, useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { Category, Listing, priceText, request } from "./api";
import { Action, Choices, ErrorNotice, Input, Loading, Screen, errorMessage, ui } from "./ui";
import { ComparisonTable, RecommendationCard, SelectedVehicle, VehiclePhoto } from "./ComparisonPresentation";
import { recommendFromFacts } from "./comparisonInsights";
import Icon from "./Icon";
import SavedComparison from "./SavedComparison";

type Comparison = { listings: Listing[] };
type Analysis = { aiUsed: boolean; statusMessage: string; recommendedPublicId?: string | null; recommendationReasons: string[]; highlights: string[]; caveats: string[]; assessments: { publicId: string; advantages: string[]; limitations: string[]; missingData: string[] }[] };
export default function ComparisonScreen({ token, selected, onSelect, onDetail }: { token: string | null; selected: Listing[]; onSelect: (items: Listing[]) => void; onDetail: (id: string) => void }) {
  const [chooser, setChooser] = useState(false);
  const [available, setAvailable] = useState<Listing[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [error, setError] = useState("");
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState("");
  const [budget, setBudget] = useState("");
  const [needs, setNeeds] = useState("");
  const [priority, setPriority] = useState("BALANCED");
  const [retry, setRetry] = useState(0);
  const key = selected.map(item => item.publicId).join(",");
  const alive = useRef(true);
  const analysisRequest = useRef<AbortController | null>(null);
  const context = key + "|" + budget + "|" + needs + "|" + priority;
  const latestContext = useRef(context); latestContext.current = context;
  useEffect(() => { alive.current = true; return () => { alive.current = false; analysisRequest.current?.abort(); }; }, []);
  useEffect(() => { void request<Category[]>("/marketplace/categories", token).then(value => setCategories(Array.isArray(value) ? value : [])).catch(() => undefined); }, [token]);
  useEffect(() => {
    const controller = new AbortController(); setComparison(null); setError(""); setLoading(false);
    if (selected.length < 2) return;
    setLoading(true);
    void request<Comparison>("/marketplace/comparisons?ids=" + encodeURIComponent(key), token, { signal: controller.signal })
      .then(value => { if (!controller.signal.aborted) setComparison(value); })
      .catch(cause => { if (!controller.signal.aborted) setError(errorMessage(cause)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [key, token, retry]);
  useEffect(() => { setAnalysis(null); setAnalysisError(""); analysisRequest.current?.abort(); setAnalyzing(false); }, [context]);
  useEffect(() => {
    if (!chooser) return; let active = true; setChoosing(true); setError("");
    void request<Listing[]>("/marketplace/listings", token).then(items => { if (active) setAvailable(items); })
      .catch(cause => { if (active) setError(errorMessage(cause)); }).finally(() => { if (active) setChoosing(false); });
    return () => { active = false; };
  }, [chooser, token, retry]);
  const analyze = async () => {
    if (analyzing || selected.length < 2) return;
    const value = Number(budget);
    if (budget && (!Number.isFinite(value) || value <= 0)) { setAnalysisError("Nhập ngân sách hợp lệ."); return; }
    const controller = new AbortController(); analysisRequest.current = controller; const captured = context;
    setAnalyzing(true); setAnalysis(null); setAnalysisError("");
    try {
      const result = await request<Analysis>("/marketplace/comparisons/analyze", token, { body: { listingIds: selected.map(item => item.publicId), budget: budget ? value : undefined, needs: needs.trim(), priority }, timeout: 100000, signal: controller.signal });
      if (alive.current && latestContext.current === captured && !controller.signal.aborted) setAnalysis(result);
    } catch (cause) { if (alive.current && !controller.signal.aborted) setAnalysisError("Chưa nhận được phân tích AI. " + errorMessage(cause)); }
    finally { if (alive.current && latestContext.current === captured) setAnalyzing(false); }
  };
  const items = comparison?.listings || selected;
  const facts = recommendFromFacts(items, budget && Number(budget) > 0 ? Number(budget) : undefined, priority, categories);
  const recommendation = analysis?.recommendedPublicId
    ? { publicId: analysis.recommendedPublicId, heading: "Xe được đề xuất theo nhu cầu của bạn", reasons: analysis.recommendationReasons }
    : facts;
  const choices = available.filter(item => !selected.some(value => value.publicId === item.publicId) && (item.title + " " + item.province).toLocaleLowerCase("vi").includes(search.toLocaleLowerCase("vi")));
  return <Screen title="So sánh xe" subtitle="Chọn 2–3 xe để đối chiếu thông số và nhận tư vấn lựa chọn từ AI.">
    <View style={s.aiIntro}><View style={s.aiTitle}><Icon name="sparkles" color="#6d28d9" /><Text style={s.aiTitleText}>So sánh xe tích hợp AI</Text></View><Text style={ui.muted}>AI phân tích ưu, nhược điểm và gợi ý xe phù hợp với ngân sách, nhu cầu của bạn.</Text></View>
    {token ? <SavedComparison disabled={loading || analyzing} key={token} token={token} selected={selected} onSelect={onSelect} /> : null}
    <Action title={"Thêm xe (" + selected.length + "/3)"} onPress={() => setChooser(true)} disabled={selected.length >= 3 || analyzing} />
    {items.map((item, index) => <SelectedVehicle key={item.publicId} item={item} index={index} recommended={item.publicId === recommendation.publicId} disabled={analyzing} onRemove={() => onSelect(selected.filter(value => value.publicId !== item.publicId))} onDetail={() => onDetail(item.publicId)} />)}
    <ErrorNotice text={error} />{error ? <Action title="Thử tải lại" secondary onPress={() => setRetry(value => value + 1)} /> : null}
    {loading ? <Loading text="Đang đối chiếu thông tin xe..." /> : null}
    {items.length >= 2 ? <>
      <ComparisonTable items={items} categories={categories} />
      <Text style={ui.heading}>Tư vấn lựa chọn bằng AI</Text>
      <Text style={ui.muted}>Nhập nhu cầu và nhấn Phân tích bằng AI để nhận lý do lựa chọn cùng những điểm cần kiểm tra trước khi mua.</Text>
      <Input label="Ngân sách (VND, không bắt buộc)" value={budget} onChangeText={setBudget} keyboardType="numeric" />
      <Input label="Nhu cầu sử dụng" value={needs} onChangeText={setNeeds} multiline maxLength={2000} placeholder="Đi làm, đi xa, chở gia đình..." />
      <Choices label="Ưu tiên" value={priority} onChange={setPriority} options={[{ value: "BALANCED", label: "Cân bằng" }, { value: "PRICE", label: "Giá thấp" }, { value: "MILEAGE", label: "Đi ít" }, { value: "YEAR", label: "Đời mới" }, { value: "RANGE", label: "Đi xa" }]} />
      <Action title={analyzing ? "AI đang phân tích..." : analysis ? "Phân tích lại bằng AI" : "Phân tích bằng AI"} disabled={analyzing || loading} onPress={() => void analyze()} />
      {analyzing ? <Loading text="AI đang phân tích thông số và nhu cầu của bạn..." /> : null}
      <ErrorNotice text={analysisError} />
      {analysisError ? <Text style={ui.muted}>Gợi ý hiện tại dựa trên thông số và ưu tiên đã chọn. Bạn có thể thử phân tích bằng AI lại.</Text> : null}
      {analysis ? <View style={s.aiIntro}><View style={s.aiTitle}><Icon name="sparkles" /><Text style={s.aiTitleText}>{analysis.aiUsed ? "AI đã phân tích các xe của bạn" : "AI tạm thời chưa sẵn sàng"}</Text></View><Text style={ui.muted}>{analysis.aiUsed ? "Kết quả bên dưới có phân tích từ AI theo thông số và nhu cầu bạn cung cấp." : "Gợi ý bên dưới được đối chiếu từ dữ liệu và ưu tiên đã chọn, chưa có phân tích từ AI."}</Text></View> : null}
      <RecommendationCard recommendation={recommendation} items={items} aiUsed={!!analysis?.aiUsed && !!analysis.recommendedPublicId} onDetail={onDetail} />
      {analysis ? <View style={ui.card}><Text style={ui.heading}>{analysis.aiUsed ? "Phân tích chi tiết từ AI" : "Đối chiếu dữ liệu xe"}</Text><Text style={ui.muted}>{analysis.statusMessage}</Text>
        {analysis.highlights?.map((text, index) => <Text key={index} style={ui.text}>{"• " + text}</Text>)}
        {analysis.assessments?.map(item => <View key={item.publicId} style={ui.card}><Text style={ui.heading}>{items.find(value => value.publicId === item.publicId)?.title}</Text>
          <Text style={{ color: "#15803d", fontWeight: "800", marginVertical: 9 }}>Điểm có lợi</Text>{item.advantages.map((text, index) => <Text key={index} style={ui.text}>{"✓ " + text}</Text>)}
          <Text style={{ color: "#a16207", fontWeight: "800", marginVertical: 9 }}>Điểm cần cân nhắc</Text>{item.limitations.map((text, index) => <Text key={index} style={ui.text}>{"• " + text}</Text>)}
          <Text style={ui.heading}>Thông tin cần xác minh thêm</Text>{item.missingData.map((text, index) => <Text key={index} style={ui.muted}>{"• " + text}</Text>)}
        </View>)}{analysis.caveats?.map((text, index) => <Text key={index} style={ui.muted}>{text}</Text>)}</View> : null}
    </> : <Text style={ui.muted}>Thêm ít nhất 2 xe để xem bảng so sánh và kết luận theo nhu cầu.</Text>}
    <Modal visible={chooser} animationType="slide" onRequestClose={() => setChooser(false)}><Screen title="Chọn xe để so sánh">
      <Action title="Đóng" secondary onPress={() => setChooser(false)} /><Input label="Tìm xe" value={search} onChangeText={setSearch} /><ErrorNotice text={error} />
      {choosing ? <Loading /> : null}{choices.map(item => <Pressable key={item.publicId} accessibilityLabel={"Chọn " + item.title} style={[ui.card, { flexDirection: "row", gap: 12, alignItems: "center" }]} onPress={() => { if (selected.length < 3) onSelect([...selected, item]); setChooser(false); }}><VehiclePhoto item={item} small /><View style={{ flex: 1 }}><Text style={ui.text}>{item.title}</Text><Text style={ui.price}>{priceText(item.price)}</Text><Text style={ui.muted}>{item.province}</Text></View></Pressable>)}
      {!choosing && !choices.length ? <Text style={ui.muted}>Không có xe phù hợp để thêm.</Text> : null}{error ? <Action title="Thử tải danh sách xe" onPress={() => setRetry(value => value + 1)} /> : null}
    </Screen></Modal>
  </Screen>;
}
const s = StyleSheet.create({ aiIntro: { backgroundColor: "#f2eaff", borderWidth: 1, borderColor: "#d5bcf5", borderRadius: 16, padding: 15, marginVertical: 10 }, aiTitle: { flexDirection: "row", alignItems: "center", gap: 9, marginBottom: 8 }, aiTitleText: { flex: 1, color: "#5b21b6", fontSize: 16, lineHeight: 23, fontWeight: "800" } });
