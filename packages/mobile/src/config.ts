import Constants from "expo-constants";

const defaultOrigin = "https://kineticstore.online";
const host = Constants.expoConfig?.hostUri?.split(":")[0];
const development = __DEV__ && host && !["localhost", "127.0.0.1"].includes(host);
function serverUrl(value: string) {
  const url = new URL(value);
  if ((url.protocol !== "https:" && !(__DEV__ && url.protocol === "http:"))
      || url.username || url.password || url.hash || url.search) {
    throw new Error("Địa chỉ máy chủ MOTIONX không hợp lệ.");
  }
  return url;
}

export const webOrigin = serverUrl(process.env.EXPO_PUBLIC_WEB_URL?.trim()
  || Constants.expoConfig?.extra?.webUrl
  || (development ? `http://${host}:5173` : defaultOrigin)).origin;
export const apiBase = serverUrl(process.env.EXPO_PUBLIC_API_URL?.trim()
  || (development && !process.env.EXPO_PUBLIC_WEB_URL?.trim()
    ? `http://${host}:8080/api/v1`
    : `${webOrigin}/api/v1`)).toString().replace(/\/$/, "");

export function webDestination(path: string) {
  const url = new URL(path, webOrigin);
  const origin = new URL(webOrigin);
  if (url.origin !== origin.origin || !["http:", "https:"].includes(url.protocol)) {
    throw new Error("Đường dẫn không thuộc MOTIONX.");
  }
  return url.toString();
}
