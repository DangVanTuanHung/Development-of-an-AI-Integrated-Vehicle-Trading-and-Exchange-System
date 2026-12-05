import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

const DEFAULT_API_BASE_URL = "/api/v1";

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, "../..", "");
  const configuredApi = env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL;
  const localApi = /^https?:\/\/(localhost|127\.0\.0\.1)(?::\d+)?(?:\/|$)/.test(configuredApi);
  // A browser on 127.0.0.1 must not depend on a SameSite cookie for localhost.
  // Keep the cookie HttpOnly and send local web traffic through the same origin.
  const useProxy = command === "serve" || localApi || configuredApi.startsWith("/");
  const upstream = new URL(configuredApi, "http://localhost:8080/api/v1");
  const proxy = {
    "/api": { target: upstream.origin, changeOrigin: true, cookieDomainRewrite: "" }
  };

  return {
    envDir: "../..",
    plugins: [react()],
    server: { proxy },
    preview: { proxy },
    define: {
      __API_BASE_URL__: JSON.stringify(useProxy ? upstream.pathname.replace(/\/$/, "") : configuredApi)
    }
  };
});
