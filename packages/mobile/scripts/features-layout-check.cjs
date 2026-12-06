const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
(async () => {
  const base = "http://127.0.0.1:5173/api/v1";
  const all = await (await fetch(base + "/marketplace/listings")).json();
  const chosen = [all.find(item => item.title.includes("Dat Bike Weaver")), all.find(item => item.title.includes("Janus"))];
  assert.ok(chosen.every(Boolean));
  for (const item of chosen) { const response = await fetch(new URL(item.imageUrl, "http://127.0.0.1:5173")); item.imageUrl = "data:image/webp;base64," + Buffer.from(await response.arrayBuffer()).toString("base64"); }
  const categories = await (await fetch(base + "/marketplace/categories")).json();
  const exchange = { publicId: "preview-exchange", status: "PENDING", initiatorId: 2, recipientId: 1, initiatorName: "Người đề nghị", recipientName: "Bạn", currentOfferId: 1, offeredListingPublicId: chosen[0].publicId, offeredTitle: chosen[0].title, offeredPrice: chosen[0].price, offeredImageUrl: chosen[0].imageUrl, requestedListingPublicId: chosen[1].publicId, requestedTitle: chosen[1].title, requestedPrice: chosen[1].price, requestedImageUrl: chosen[1].imageUrl, offers: [{ id: 1, version: 1, proposerId: 2, payerId: null, amount: 0, message: "Hai bên xem xe và giấy tờ trước khi bàn giao." }], transaction: null };
  const fixture = { listings: chosen, categories, exchange };
  const page = await (await fetch("http://127.0.0.1:9222/json/new?about:blank", { method: "PUT" })).json();
  const socket = new WebSocket(page.webSocketDebuggerUrl); await new Promise(resolve => socket.addEventListener("open", resolve, { once: true }));
  let nextId = 0; const pending = new Map(); const errors = [];
  socket.addEventListener("message", event => { const value = JSON.parse(event.data); if (value.method === "Runtime.exceptionThrown") errors.push(value.params.exceptionDetails.exception?.description || value.params.exceptionDetails.text); const callback = pending.get(value.id); if (callback) { pending.delete(value.id); value.error ? callback.reject(value.error) : callback.resolve(value.result); } if (value.method === "Fetch.requestPaused") { const html = '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#root{height:100%;margin:0;display:flex;flex:1}body{overflow:hidden}</style></head><body><div id="root"></div><script src="/packages/mobile/scripts/features-preview.tsx.bundle?platform=web&dev=true&lazy=true"></script></body></html>'; void send("Fetch.fulfillRequest", { requestId: value.params.requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "text/html" }], body: Buffer.from(html).toString("base64") }); } });
  const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++nextId; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); });
  const evaluate = async expression => { const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails)); return result.result.value; };
  const folder = path.resolve(__dirname, "../../..", "node_modules/.cache/mobile-verification"); fs.mkdirSync(folder, { recursive: true });
  const capture = async name => { const image = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(folder, name), Buffer.from(image.data, "base64")); };
  const ready = async text => { for (let i = 0; i < 100; i++) { if (await evaluate("document.body?.innerText?.includes(" + JSON.stringify(text) + ")")) return; if (errors.length) throw new Error(errors.join("\n")); await pause(250); } throw new Error("Missing screen text: " + text); };
  try {
    await send("Page.enable"); await send("Runtime.enable"); await send("Fetch.enable", { patterns: [{ urlPattern: "*:8082/__native_feature_preview*", requestStage: "Request" }] });
    await send("Page.addScriptToEvaluateOnNewDocument", { source: "window.__mobileAudit=" + JSON.stringify(fixture) + "; const originalFetch=window.fetch; window.fetch=(url,options)=>{const target=String(url);if(target.includes('/api/v1/marketplace/')){let data=target.includes('/categories')?window.__mobileAudit.categories:target.includes('/comparisons?')?{listings:window.__mobileAudit.listings}:target.includes('/exchanges/')?window.__mobileAudit.exchange:target.endsWith('/exchanges')?[window.__mobileAudit.exchange]:target.includes('/seller/listings')?[]:window.__mobileAudit.listings;return Promise.resolve(new Response(JSON.stringify(data),{status:200,headers:{'Content-Type':'application/json'}}));}return originalFetch(url,options);};" });
    for (const width of [320, 390]) {
      await send("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 1, mobile: true });
      await send("Page.navigate", { url: "http://127.0.0.1:8082/__native_feature_preview?screen=comparison" }); await ready("Ngân sách");
      await evaluate('document.querySelector(\'[aria-label="Ngân sách (VND, không bắt buộc)"]\').focus()'); await send("Input.insertText", { text: "30000000" }); await ready("Phù hợp hơn với ngân sách");
      assert.ok(await evaluate("document.querySelectorAll('[aria-label*=\"có ưu thế\"]').length > 0"), "Winning values highlighted");
      await evaluate("document.querySelector('[data-testid=\"comparison-conclusion\"]').scrollIntoView({behavior:'instant',block:'center'})"); await pause(500); await capture("comparison-conclusion-" + width + ".png");
      assert.equal(await evaluate("innerWidth"), width, "Comparison table must not expand the layout viewport");
      assert.ok(await evaluate("document.querySelector('[data-testid=\"comparison-conclusion\"]').getBoundingClientRect().right<=innerWidth+1"), "Conclusion card fits viewport");
      assert.ok(await evaluate("document.documentElement.scrollWidth<=innerWidth+1"), "Comparison page fits viewport");
      await send("Page.navigate", { url: "http://127.0.0.1:8082/__native_feature_preview?screen=exchange" }); await ready("Chấp nhận thỏa thuận");
      assert.equal(await evaluate("innerWidth"), width, "Exchange must retain phone viewport width");
      assert.ok(await evaluate("document.documentElement.scrollWidth<=innerWidth+1"), "Exchange fits viewport");
      await capture("exchange-native-" + width + ".png"); console.log("PASS native comparison and exchange at " + width + "px");
    }
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally { socket.close(); await fetch("http://127.0.0.1:9222/json/close/" + page.id); }
})().catch(error => { console.error(error); process.exitCode = 1; });
