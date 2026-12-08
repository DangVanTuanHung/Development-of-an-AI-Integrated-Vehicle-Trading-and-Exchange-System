// Read-only route audit using the isolated QA account from live-audit.cjs.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const folder = path.resolve(__dirname, "../../..", "node_modules/.cache/mobile-audit");
const { token } = JSON.parse(fs.readFileSync(path.join(folder, "session.json"), "utf8"));
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
(async () => {
  const listings = await (await fetch("http://127.0.0.1:5173/api/v1/marketplace/listings")).json();
  const products = await (await fetch("http://127.0.0.1:5173/api/v1/products")).json();
  const routes = ["/", "/store", "/listing/" + listings[0].publicId, "/seller/" + listings[0].sellerId, "/favorites", "/my-listings", "/deals", "/messages", "/sell", "/viewings", "/exchanges", "/profile", "/notifications", "/support", "/my-reports", "/compare", "/compare-listings?ids=" + listings.slice(0, 2).map(item => item.publicId).join(","), "/chatbot", "/info/about", "/info/safety", "/info/shipping", "/info/privacy", "/info/terms", "/product/" + products[0].slug, "/checkout"];
  const page = await (await fetch("http://127.0.0.1:9222/json/new?about:blank", { method: "PUT" })).json();
  const socket = new WebSocket(page.webSocketDebuggerUrl); await new Promise(resolve => socket.addEventListener("open", resolve, { once: true }));
  let nextId = 0; const pending = new Map(); let errors = [];
  socket.addEventListener("message", event => { const value = JSON.parse(event.data); if (value.method === "Runtime.exceptionThrown") errors.push(value.params.exceptionDetails.exception?.description || value.params.exceptionDetails.text); const callback = pending.get(value.id); if (callback) { pending.delete(value.id); value.error ? callback.reject(value.error) : callback.resolve(value.result); } });
  const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++nextId; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); });
  const evaluate = async expression => { const result = await send("Runtime.evaluate", { expression, returnByValue: true }); if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails)); return result.result.value; };
  const report = [];
  try {
    await send("Page.enable"); await send("Runtime.enable"); await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await send("Page.addScriptToEvaluateOnNewDocument", { source: "if(location.origin==='http://127.0.0.1:5173')sessionStorage.setItem('motionx.tab-auth.v1'," + JSON.stringify(token) + ");" });
    for (const route of routes) {
      errors = []; await send("Page.navigate", { url: "http://127.0.0.1:5173" + route });
      for (let attempt = 0; attempt < 60; attempt++) { if (await evaluate("document.readyState==='complete' && (document.body?.innerText?.length || 0)>30")) break; await pause(100); }
      await pause(600);
      const metrics = await evaluate("({width:innerWidth,page:document.documentElement.scrollWidth,hasContent:(document.body?.innerText?.length||0)>30})");
      const passed = metrics.width === 390 && metrics.page <= 391 && metrics.hasContent && !errors.length;
      report.push({ route, ...metrics, runtimeErrors: errors, passed });
      console.log((passed ? "PASS " : "FAIL ") + route + " viewport=" + metrics.width + " content=" + metrics.page + (errors.length ? " runtime errors" : ""));
    }
    fs.writeFileSync(path.join(folder, "web-route-report.json"), JSON.stringify(report, null, 2));
    assert.ok(report.every(item => item.passed), "Some mobile routes failed; inspect web-route-report.json");
  } finally { socket.close(); await fetch("http://127.0.0.1:9222/json/close/" + page.id); }
})().catch(error => { console.error(error); process.exitCode = 1; });
