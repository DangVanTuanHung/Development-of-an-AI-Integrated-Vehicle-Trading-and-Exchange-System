import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";

export const colors = { purple: "#6d28d9", ink: "#24133d", muted: "#756b80" };
export function Screen({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return <ScrollView style={{ flex: 1, width: "100%", minWidth: 0 }} keyboardShouldPersistTaps="handled" contentContainerStyle={ui.page}><Text style={ui.title}>{title}</Text>{subtitle ? <Text style={ui.muted}>{subtitle}</Text> : null}{children}</ScrollView>;
}
export function Action({ title, onPress, secondary, disabled, tone }: { title: string; onPress: () => void; secondary?: boolean; disabled?: boolean; tone?: "success" }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[ui.action, tone === "success" && { backgroundColor: "#15803d" }, secondary && ui.secondary, disabled && { opacity: .45 }]}><Text style={[ui.actionText, secondary && { color: colors.purple }]}>{title}</Text></Pressable>;
}
export function Input({ label, ...props }: TextInputProps & { label: string }) {
  return <View style={ui.field}><Text style={ui.label}>{label}</Text><TextInput accessibilityLabel={label} placeholderTextColor="#998da7" {...props} style={[ui.input, props.multiline && { minHeight: 90, textAlignVertical: "top" }, props.style]} /></View>;
}
export function Choices({ label, value, options, onChange }: { label?: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void }) {
  return <View style={ui.field}>{label ? <Text style={ui.label}>{label}</Text> : null}<View style={ui.wrap}>{options.map(item => <Pressable accessibilityRole="radio" accessibilityState={{ selected: value === item.value }} key={item.value} onPress={() => onChange(item.value)} style={[ui.choice, value === item.value && ui.selected]}><Text style={[ui.choiceText, value === item.value && { color: "white" }]}>{item.label}</Text></Pressable>)}</View></View>;
}
export function ErrorNotice({ text }: { text: string }) { return text ? <Text accessibilityRole="alert" style={ui.error}>{text}</Text> : null; }
export function Loading({ text = "Đang tải..." }: { text?: string }) { return <View style={ui.loading}><ActivityIndicator color={colors.purple} /><Text style={ui.muted}>{text}</Text></View>; }
export const errorMessage = (error: unknown) => error instanceof Error ? error.message : "Không thực hiện được thao tác. Vui lòng thử lại.";
export const ui = StyleSheet.create({
  page: { padding: 18, paddingBottom: 32, width: "100%", minWidth: 0 }, title: { fontSize: 26, color: colors.ink, fontWeight: "900", marginBottom: 7 }, heading: { fontSize: 18, fontWeight: "800", color: colors.ink, marginVertical: 12 },
  muted: { fontSize: 13, color: colors.muted, lineHeight: 21, marginBottom: 10 }, text: { fontSize: 15, color: colors.ink, lineHeight: 23 }, label: { color: "#51465e", fontWeight: "700", fontSize: 13, marginBottom: 7 }, field: { marginVertical: 7 }, input: { backgroundColor: "white", borderColor: "#dfd5ec", borderWidth: 1, borderRadius: 13, padding: 13, color: colors.ink, fontSize: 15 },
  card: { backgroundColor: "white", borderWidth: 1, borderColor: "#e7def1", borderRadius: 16, padding: 15, marginVertical: 7 }, action: { backgroundColor: colors.purple, minHeight: 46, padding: 13, borderRadius: 13, justifyContent: "center", marginVertical: 5 }, secondary: { backgroundColor: "white", borderColor: "#c4b5fd", borderWidth: 1 }, actionText: { color: "white", fontWeight: "800", fontSize: 14, textAlign: "center" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 7 }, choice: { paddingHorizontal: 13, paddingVertical: 10, borderRadius: 20, borderColor: "#ddd0ed", borderWidth: 1, backgroundColor: "white" }, selected: { backgroundColor: colors.purple, borderColor: colors.purple }, choiceText: { color: colors.purple, fontSize: 13, fontWeight: "700" }, error: { backgroundColor: "#fff0f0", padding: 13, color: "#b91c1c", borderRadius: 12, marginVertical: 10, lineHeight: 21 }, loading: { paddingVertical: 20, alignItems: "center", gap: 10 }, image: { height: 140, width: "100%", borderRadius: 12, backgroundColor: "#f7f3fc" }, price: { color: colors.purple, fontSize: 20, fontWeight: "900", marginVertical: 7 },
});
