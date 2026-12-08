module.exports = ({ config }) => {
  const webUrl = process.env.EXPO_PUBLIC_WEB_URL?.trim();
  const releaseBuild = process.env.EAS_BUILD === "true" || process.env.MOTIONX_RELEASE_BUILD === "true";
  if (releaseBuild) {
    let url;
    try { url = new URL(webUrl); } catch { throw new Error("Set EXPO_PUBLIC_WEB_URL to your deployed HTTPS website before building the APK."); }
    if (url.protocol !== "https:" || ["localhost", "127.0.0.1", "example.com"].includes(url.hostname)
      || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
      throw new Error("EXPO_PUBLIC_WEB_URL must be the public HTTPS origin, e.g. https://your-domain.com");
    }
  }
  return {
    ...config,
    extra: {
      ...config.extra,
      ...(webUrl ? { webUrl: new URL(webUrl).origin } : {}),
      ...(process.env.EXPO_PUBLIC_EAS_PROJECT_ID ? { eas: { projectId: process.env.EXPO_PUBLIC_EAS_PROJECT_ID } } : {}),
    },
  };
};
