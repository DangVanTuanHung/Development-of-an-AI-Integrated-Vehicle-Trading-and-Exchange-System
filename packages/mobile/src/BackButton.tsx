import { Pressable, StyleSheet, Text } from "react-native";
import Icon from "./Icon";

export default function BackButton({ onPress, light = false }: { onPress: () => void; light?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" hitSlop={6} onPress={onPress}
    style={({ pressed }) => [s.button, light && s.light, pressed && { backgroundColor: light ? "#ffffff45" : "#e5d6fa" }]}>
    <Icon name="arrow-back" size={27} color={light ? "white" : "#6d28d9"} /><Text style={[s.label, light && { color: "white" }]}>Quay lại</Text>
  </Pressable>;
}
const s = StyleSheet.create({
  button: { minHeight: 48, minWidth: 112, paddingHorizontal: 13, paddingVertical: 10, borderRadius: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: "#f3ebff", borderWidth: 1, borderColor: "#e3d4f5", flexShrink: 0 },
  light: { backgroundColor: "#ffffff25", borderColor: "#ffffff40" },
  label: { color: "#6d28d9", fontSize: 14, fontWeight: "800" },
});
