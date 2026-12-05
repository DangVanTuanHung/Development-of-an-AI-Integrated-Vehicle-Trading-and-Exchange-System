// sessionStorage survives reloads while remaining separate for each browser tab.
const KEY = "motionx.tab-auth.v1";
const REMEMBERED_KEY = "motionx.remembered-auth.v1";
export const isBrowserTab = () => typeof window !== "undefined";
export const readTabToken = (): string | null => {
  if (!isBrowserTab()) return null;
  try { return window.sessionStorage.getItem(KEY); } catch { return null; }
};
export const readRememberedToken = (): string | null => {
  if (!isBrowserTab()) return null;
  try { return window.localStorage.getItem(REMEMBERED_KEY); } catch { return null; }
};
export const readAuthToken = (): string | null => readTabToken() || readRememberedToken();
export const saveTabToken = (token: string | null) => {
  if (!isBrowserTab()) return;
  if (token) window.sessionStorage.setItem(KEY, token);
  else window.sessionStorage.removeItem(KEY);
};
export const saveRememberedToken = (token: string | null) => {
  if (!isBrowserTab()) return;
  try {
    if (token) window.localStorage.setItem(REMEMBERED_KEY, token);
    else window.localStorage.removeItem(REMEMBERED_KEY);
  } catch {
    // Storage can be disabled by the browser; login should still work for this tab.
  }
};
