import Ionicons from "@expo/vector-icons/Ionicons";
import type { ComponentProps } from "react";
export default function Icon({ name, size = 22, color = "#6d28d9" }: { name: ComponentProps<typeof Ionicons>["name"]; size?: number; color?: string }) {
  return <Ionicons name={name} size={size} color={color} />;
}
