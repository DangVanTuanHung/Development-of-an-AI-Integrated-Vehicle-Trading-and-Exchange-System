const sameOrigin = "https://motionx.local";

export function internalNotificationTarget(value?: string | null) {
  if (!value?.startsWith("/") || value.startsWith("//") || /[\\\p{Cc}]/u.test(value) || /^\/%2f/i.test(value)) return null;
  try {
    const url = new URL(value, sameOrigin);
    return url.origin === sameOrigin ? url.pathname + url.search + url.hash : null;
  } catch {
    return null;
  }
}
