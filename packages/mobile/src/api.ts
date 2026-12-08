import Constants from "expo-constants";
import { fetch as expoFetch } from "expo/fetch";
import { File } from "expo-file-system";
import { Platform } from "react-native";
import { navigationChanged } from "./navigationEvents";

const fallback = "https://motionx-vehicle-marketplace.vercel.app";
export const webOrigin = (() => {
  const host = Constants.expoConfig?.hostUri?.split(":")[0];
  const local = __DEV__ && host && !["localhost", "127.0.0.1"].includes(host) ? `http://${host}:5173` : fallback;
  try { return new URL(process.env.EXPO_PUBLIC_WEB_URL?.trim() || Constants.expoConfig?.extra?.webUrl || local).origin; }
  catch { return fallback; }
})();

export type Listing = {
  publicId: string; sellerId: number; sellerName: string; sellerPhone?: string;
  title: string; description: string; price: number; province: string; district?: string;
  condition: string; status: string; imageUrl?: string; images?: string[];
  manufactureYear?: number; mileageKm?: number; exchangeAllowed?: boolean;
  brandId?: number | null; categoryId: number; modelId?: number | null;
  brandName?: string | null; modelName?: string | null;
  listingType?: string; negotiable?: boolean; registrationYear?: number;
  exteriorColor?: string; fuelType?: string; transmission?: string; engineCapacityCc?: number;
  rangeKm?: number; seats?: number; ownersCount?: number; origin?: string; addressText?: string;
};
export type Category = { id: number; name: string; slug: string };
export type Brand = { id: number; name: string; slug: string };
export type Conversation = { publicId: string; listingPublicId?: string; listingTitle: string; listingImageUrl?: string; listingPrice?: number; otherName: string; otherAvatarUrl?: string; otherPhone?: string; lastMessage?: string; lastMessageAt?: string; unreadCount: number };
export type Message = { publicId: string; senderId: number; senderName: string; content?: string; messageType: string; attachmentUrl?: string; fileName?: string; mimeType?: string; latitude?: string | number; longitude?: string | number; read?: boolean; createdAt: string };
export type Profile = { userId: number; username: string; firstName?: string; lastName?: string; email: string; phoneNumber?: string; avatarUrl?: string | null; verified?: boolean; roles: string[] };
export type Product = { id: number; name: string; slug: string; description: string; price: number; discountPrice?: number; images: string[]; category?: { name: string }; rating?: number };

export const mediaUrl = (value?: string) => value ? new URL(value, webOrigin).toString() : undefined;
export const priceText = (value: number) => `${Math.round(value || 0).toLocaleString("vi-VN")} ₫`;

export class ApiError extends Error { constructor(message: string, public status: number) { super(message); } }

function readErrorMessage(value: unknown, depth = 0): string | undefined {
  if (typeof value === "string") {
    const message = value.trim();
    return message && !message.startsWith("<") && message !== "[object Object]" ? message : undefined;
  }
  if (!value || typeof value !== "object" || depth === 3) return undefined;
  const fields = value as Record<string, unknown>;
  return readErrorMessage(fields.message, depth + 1)
    || readErrorMessage(fields.detail, depth + 1)
    || readErrorMessage(fields.error, depth + 1);
}

const unavailable = "Không kết nối được với máy chủ MOTIONX. Hãy kiểm tra địa chỉ máy chủ và kết nối mạng.";

async function verifyAuthServer(signal: AbortSignal) {
  try {
    const response = await expoFetch(`${webOrigin}/api/v1/health/ready`, {
      signal, credentials: "omit", redirect: "error",
    });
    const health = response.ok ? await response.json() : null;
    if (health?.application === "ebike-backend" && health.status === "UP") return;
  } catch { /* Leave the user's credentials on the device when verification fails. */ }
  throw new ApiError(unavailable, 503);
}

export async function request<T>(path: string, token?: string | null, options: { method?: string; body?: unknown; form?: FormData; timeout?: number; signal?: AbortSignal } = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  const controller = new AbortController();
  const abort = () => controller.abort();
  options.signal?.addEventListener("abort", abort);
  if (options.signal?.aborted) controller.abort();
  const timer = setTimeout(abort, options.timeout || 40000);
  try {
    const sendsCredentials = path === "/auth/login/enhanced" || path === "/auth/register";
    if (sendsCredentials) await verifyAuthServer(controller.signal);
    const response = await expoFetch(`${webOrigin}/api/v1${path}`, {
      method: options.method || (options.body || options.form ? "POST" : "GET"),
      headers,
      body: options.form || (options.body === undefined ? undefined : JSON.stringify(options.body)),
      signal: controller.signal,
      credentials: "omit",
      ...(sendsCredentials ? { redirect: "error" as const } : {}),
    });
    const raw = await response.text();
    let value: unknown;
    try { value = raw ? JSON.parse(raw) : null; }
    catch {
      if (response.ok) throw new ApiError(unavailable, 502);
    }
    if (!response.ok) {
      const message = readErrorMessage(value) || (response.status === 404 || response.status >= 500
        ? unavailable : `Yêu cầu thất bại (${response.status}).`);
      throw new ApiError(message, response.status);
    }
    const method = options.method || (options.body || options.form ? "POST" : "GET");
    if ((method !== "GET" && !path.endsWith("/typing")) || (method === "GET" && /\/conversations\/[^/]+\/messages$/.test(path))) navigationChanged();
    return value as T;
  } catch (cause) {
    if (cause instanceof ApiError) throw cause;
    throw new Error(controller.signal.aborted ? "Máy chủ chưa trả lời trong thời gian cho phép. Dữ liệu vẫn được giữ; hãy thử lại." : "Chưa gửi được dữ liệu đến máy chủ. Hãy kiểm tra kết nối và thử lại; nội dung đang nhập vẫn được giữ.");
  } finally { clearTimeout(timer); options.signal?.removeEventListener("abort", abort); }
}

export type UploadAsset = { uri: string; name?: string | null; fileName?: string | null; mimeType?: string | null; file?: globalThis.File };
export async function uploadForm(assets: UploadAsset | UploadAsset[], field = "file") {
  const form = new FormData();
  for (const asset of Array.isArray(assets) ? assets : [assets]) {
    if (Platform.OS === "web") {
      const blob = asset.file || await (await expoFetch(asset.uri)).blob();
      form.append(field, blob, asset.name || asset.fileName || "vehicle.jpg");
    } else {
      const file = new File(asset.uri);
      if (!file.exists || file.size === 0) throw new Error("Không đọc được tệp đã chọn. Hãy chọn lại ảnh hoặc video từ điện thoại.");
      // SDK 58's expo/fetch serializes Blob/File bytes, not proprietary {uri} parts.
      form.append(field, file);
    }
  }
  return form;
}
