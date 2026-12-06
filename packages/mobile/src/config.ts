import Constants from "expo-constants";

const defaultOrigin = "https://kineticstore.online";
const host = Constants.expoConfig?.hostUri?.split(":")[0];
const development = __DEV__ && host && !["localhost", "127.0.0.1"].includes(host);
export const webOrigin = new URL(process.env.EXPO_PUBLIC_WEB_URL?.trim()
  || Constants.expoConfig?.extra?.webUrl
  || (development ? `http://${host}:5173` : defaultOrigin)).origin;
export const apiBase = (process.env.EXPO_PUBLIC_API_URL?.trim()
  || (development ? `http://${host}:8080/api/v1` : `${webOrigin}/api/v1`)).replace(/\/$/, "");

export function webDestination(path: string) {
  const url = new URL(path, webOrigin);
  const origin = new URL(webOrigin);
  if (url.origin !== origin.origin || !["http:", "https:"].includes(url.protocol)) {
    throw new Error("Đường dẫn không thuộc MOTIONX.");
  }
  return url.toString();
}
