import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import Icon from "./Icon";

type BudgetUnit = "triệu" | "tỷ";
type Option = { value: string; label: string };
type Props = { onSubmit: (message: string, summary: string) => void; onClose: () => void; disabled?: boolean };

const categories: Option[] = ["Ô tô", "Ô tô điện", "Xe máy", "Xe máy điện", "Xe đạp điện", "Xe tải, xe ben", "Xe đạp", "Phương tiện khác", "Phụ tùng xe"].map(label => ({ value: label, label }));
const usages: Option[] = ["Đi làm hằng ngày", "Đi học", "Gia đình, đi chơi", "Giao hàng, vận chuyển", "Kinh doanh, công trình"].map(label => ({ value: label, label }));
const priorities: Option[] = ["Phù hợp ngân sách", "Đi xa, thuận tiện sạc", "Gọn nhẹ, dễ di chuyển", "Không gian và tiện nghi", "Chi phí sử dụng"].map(label => ({ value: label, label }));

const parseBudget = (amount: string, unit: BudgetUnit) => {
  const normalized = amount.trim().replace(",", ".");
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null;
  const value = Number(normalized);
  if (value > 999.99 || (unit === "triệu" && value < 1) || (unit === "tỷ" && value < 0.01)) return null;
  return { value: value * (unit === "tỷ" ? 1_000 : 1), label: `${normalized} ${unit}` };
};

function SelectField({ label, value, options, open, onToggle, onChange }: { label: string; value: string; options: Option[]; open: boolean; onToggle: () => void; onChange: (value: string) => void }) {
  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: open }} onPress={onToggle} style={styles.select}>
      <Text style={styles.selectText}>{value}</Text><Icon name={open ? "chevron-up" : "chevron-down"} size={17} color="#6d28d9" />
    </Pressable>
    {open ? <View style={styles.options}>{options.map(option => <Pressable key={option.value} accessibilityRole="radio" accessibilityState={{ selected: value === option.value }} onPress={() => onChange(option.value)} style={[styles.option, value === option.value && styles.optionSelected]}><Text style={[styles.optionText, value === option.value && styles.optionTextSelected]}>{option.label}</Text>{value === option.value ? <Icon name="checkmark" size={17} color="#6d28d9" /> : null}</Pressable>)}</View> : null}
  </View>;
}

function BudgetRow({ label, amount, unit, onAmount, onUnit }: { label: string; amount: string; unit: BudgetUnit; onAmount: (value: string) => void; onUnit: () => void }) {
  return <View style={styles.budgetRow}>
    <Text style={styles.budgetLabel}>{label}</Text>
    <TextInput accessibilityLabel={`Ngân sách ${label.toLowerCase()}`} value={amount} onChangeText={onAmount} keyboardType="decimal-pad" maxLength={6} placeholder={label === "Từ" ? "20" : "30"} placeholderTextColor="#9b90aa" style={styles.budgetInput} />
    <Pressable accessibilityRole="button" accessibilityLabel={`Đơn vị ngân sách ${label.toLowerCase()}: ${unit}`} onPress={onUnit} style={styles.unitButton}><Text style={styles.unitText}>{unit}</Text><Icon name="chevron-down" size={12} color="#6d28d9" /></Pressable>
  </View>;
}

export default function AdvisorNeedsForm({ onSubmit, onClose, disabled = false }: Props) {
  const [category, setCategory] = useState("Xe máy điện");
  const [usage, setUsage] = useState("Đi làm hằng ngày");
  const [minText, setMinText] = useState("");
  const [minUnit, setMinUnit] = useState<BudgetUnit>("triệu");
  const [maxText, setMaxText] = useState("");
  const [maxUnit, setMaxUnit] = useState<BudgetUnit>("triệu");
  const [province, setProvince] = useState("");
  const [distance, setDistance] = useState("");
  const [priority, setPriority] = useState("Phù hợp ngân sách");
  const [notes, setNotes] = useState("");
  const [openField, setOpenField] = useState<string | null>(null);
  const [error, setError] = useState("");

  const submit = () => {
    const min = minText.trim() ? parseBudget(minText, minUnit) : null;
    const max = parseBudget(maxText, maxUnit);
    if (minText.trim() && !min) return setError("Mức từ phải từ 1 đến 999,99 triệu hoặc từ 0,01 đến 999,99 tỷ.");
    if (!max) return setError("Nhập mức tối đa từ 1 đến 999,99 triệu hoặc từ 0,01 đến 999,99 tỷ.");
    if (min && min.value > max.value) return setError("Ngân sách tối đa phải lớn hơn hoặc bằng mức từ.");
    if (distance.trim() && (!/^\d+(?:[.,]\d+)?$/.test(distance.trim()) || Number(distance.replace(",", ".")) < 1 || Number(distance.replace(",", ".")) > 1500)) return setError("Quãng đường mỗi ngày phải từ 1 đến 1.500 km.");
    const budget = min ? `từ ${min.label} đến ${max.label}` : `tối đa ${max.label}`;
    const parts = ["Đổi nhu cầu. Tư vấn mua xe theo biểu mẫu", `Loại xe: ${category}`, `Ngân sách: ${budget}`, `Mục đích: ${usage}`];
    if (province.trim()) parts.push(`Khu vực: ${province.trim()}`);
    if (distance.trim()) parts.push(`Di chuyển ${distance.trim().replace(",", ".")} km mỗi ngày`);
    parts.push(`Ưu tiên: ${priority}`);
    if (notes.trim()) parts.push(`Mong muốn bổ sung: ${notes.trim()}`);
    parts.push("Đối chiếu tin đang bán và tài liệu, giải thích lựa chọn phù hợp và gợi ý xe tương tự nếu cần.");
    onSubmit(parts.join("; "), `Tìm ${category.toLowerCase()} • ${budget}${province.trim() ? ` • ${province.trim()}` : ""}`);
  };
  const select = (value: string, onChange: (value: string) => void) => { onChange(value); setOpenField(null); };

  return <View style={styles.card}>
    <View style={styles.header}><View style={{ flex: 1 }}><Text style={styles.title}>Tư vấn theo nhu cầu</Text><Text style={styles.subtitle}>Chọn thông tin để AI gợi ý xe phù hợp.</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Đóng form tư vấn" onPress={onClose} style={styles.close}><Icon name="close" size={20} color="#665779" /></Pressable></View>
    <SelectField label="Loại xe" value={category} options={categories} open={openField === "category"} onToggle={() => setOpenField(openField === "category" ? null : "category")} onChange={value => select(value, setCategory)} />
    <SelectField label="Mục đích sử dụng" value={usage} options={usages} open={openField === "usage"} onToggle={() => setOpenField(openField === "usage" ? null : "usage")} onChange={value => select(value, setUsage)} />
    <View style={styles.field}><Text style={styles.label}>Ngân sách <Text style={styles.required}>*</Text></Text><Text style={styles.help}>Nhập số và chọn triệu hoặc tỷ đồng.</Text>
      <BudgetRow label="Từ" amount={minText} unit={minUnit} onAmount={value => { setMinText(value); setError(""); }} onUnit={() => setMinUnit(minUnit === "triệu" ? "tỷ" : "triệu")} />
      <BudgetRow label="Tối đa" amount={maxText} unit={maxUnit} onAmount={value => { setMaxText(value); setError(""); }} onUnit={() => setMaxUnit(maxUnit === "triệu" ? "tỷ" : "triệu")} />
    </View>
    <View style={styles.field}><Text style={styles.label}>Tỉnh/thành phố</Text><TextInput accessibilityLabel="Tỉnh/thành phố" value={province} onChangeText={setProvince} maxLength={80} placeholder="Ví dụ: Hà Nội" placeholderTextColor="#9b90aa" style={styles.input} /></View>
    <View style={styles.field}><Text style={styles.label}>Đi mỗi ngày (km)</Text><TextInput accessibilityLabel="Đi mỗi ngày (km)" value={distance} onChangeText={setDistance} keyboardType="decimal-pad" placeholder="Ví dụ: 30" placeholderTextColor="#9b90aa" style={styles.input} /></View>
    <SelectField label="Ưu tiên" value={priority} options={priorities} open={openField === "priority"} onToggle={() => setOpenField(openField === "priority" ? null : "priority")} onChange={value => select(value, setPriority)} />
    <View style={styles.field}><Text style={styles.label}>Yêu cầu khác</Text><TextInput accessibilityLabel="Yêu cầu khác" value={notes} onChangeText={setNotes} maxLength={300} multiline placeholder="Hãng xe, mẫu xe hoặc mong muốn của bạn..." placeholderTextColor="#9b90aa" style={[styles.input, styles.notes]} /></View>
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    <Pressable accessibilityRole="button" accessibilityLabel="Nhận tư vấn phù hợp" disabled={disabled} onPress={submit} style={[styles.submit, disabled && { opacity: .5 }]}><Icon name="sparkles" size={18} color="white" /><Text style={styles.submitText}>Nhận tư vấn phù hợp</Text></Pressable>
  </View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: "white", borderRadius: 22, borderWidth: 1, borderColor: "#e7def5", padding: 16, marginBottom: 16, shadowColor: "#6d28d9", shadowOpacity: .07, shadowRadius: 14, elevation: 2 },
  header: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginBottom: 8 }, title: { color: "#24133d", fontSize: 19, fontWeight: "800" }, subtitle: { color: "#756b80", fontSize: 13, lineHeight: 19, marginTop: 4 }, close: { width: 34, height: 34, alignItems: "center", justifyContent: "center", borderRadius: 17, backgroundColor: "#f7f3fc" },
  field: { marginTop: 14 }, label: { color: "#413350", fontSize: 13, fontWeight: "700", marginBottom: 7 }, required: { color: "#e11d48" }, help: { color: "#756b80", fontSize: 12, marginBottom: 2 },
  select: { height: 48, borderWidth: 1, borderColor: "#ded3f0", borderRadius: 13, paddingHorizontal: 13, flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: "#fff" }, selectText: { color: "#24133d", fontSize: 14, flex: 1 }, options: { borderWidth: 1, borderColor: "#e9e1f5", borderRadius: 13, marginTop: 5, overflow: "hidden", backgroundColor: "#fff" }, option: { minHeight: 43, paddingHorizontal: 13, flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderBottomWidth: 1, borderBottomColor: "#f3eff8" }, optionSelected: { backgroundColor: "#f4edff" }, optionText: { color: "#413350", fontSize: 13 }, optionTextSelected: { color: "#6d28d9", fontWeight: "700" },
  budgetRow: { height: 48, flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: "#ded3f0", borderRadius: 13, marginTop: 8, overflow: "hidden" }, budgetLabel: { width: 68, color: "#51465e", fontSize: 13, fontWeight: "700", paddingLeft: 12 }, budgetInput: { flex: 1, minWidth: 0, height: "100%", paddingHorizontal: 8, color: "#24133d", fontSize: 15 }, unitButton: { width: 78, height: "100%", flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 3, borderLeftWidth: 1, borderLeftColor: "#e7def5", backgroundColor: "#f7f3ff" }, unitText: { color: "#6d28d9", fontSize: 12, fontWeight: "800" },
  input: { minHeight: 48, borderWidth: 1, borderColor: "#ded3f0", borderRadius: 13, paddingHorizontal: 13, color: "#24133d", fontSize: 14, backgroundColor: "white" }, notes: { minHeight: 80, paddingVertical: 12, textAlignVertical: "top" }, error: { color: "#b4233a", backgroundColor: "#fff0f2", borderRadius: 10, padding: 11, marginTop: 12, fontSize: 13, lineHeight: 19 }, submit: { minHeight: 48, marginTop: 18, borderRadius: 13, backgroundColor: "#6d28d9", flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 8 }, submitText: { color: "white", fontSize: 14, fontWeight: "800" }
});
