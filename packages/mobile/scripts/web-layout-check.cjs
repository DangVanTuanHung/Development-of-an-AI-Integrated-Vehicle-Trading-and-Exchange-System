// Chrome must be running with --remote-debugging-port=9222.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const base = process.env.MOTIONX_WEB_URL || 'http://127.0.0.1:5173';
const pause = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
(async () => {
  const listings = await (await fetch(`${base}/api/v1/marketplace/listings`)).json();
  const ids = listings.slice(0, 2).map(item => item.publicId).join(',');
  const page = await (await fetch('http://127.0.0.1:9222/json/new?about:blank', { method: 'PUT' })).json();
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(resolve => socket.addEventListener('open', resolve, { once: true }));
  let nextId = 0; const pending = new Map();
  socket.addEventListener('message', event => { const value = JSON.parse(event.data); const callback = pending.get(value.id); if (callback) { pending.delete(value.id); value.error ? callback.reject(value.error) : callback.resolve(value.result); } });
  const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++nextId; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); });
  const evaluate = async expression => { const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails)); return result.result.value; };
  try {
    await send('Page.enable');
    for (const width of [320, 390]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: true });
      await send('Page.navigate', { url: `${base}/compare-listings?ids=${ids}` });
      for (let attempt = 0; attempt < 60; attempt++) { if (await evaluate(`!!document.querySelector('.listing-compare-table tbody td')`)) break; await pause(250); }
      const metrics = await evaluate(`JSON.stringify({ width: innerWidth, page: document.documentElement.scrollWidth, table: document.querySelector('.compare-table-scroll')?.scrollWidth, area: document.querySelector('.compare-table-scroll')?.clientWidth, footer: !!document.querySelector('.motionx-footer') })`);
      const result = JSON.parse(metrics); assert.ok(result.table > result.area, 'Table has its own horizontal scroll'); assert.ok(result.page <= result.width + 1, `Page overflow at ${width}px: ${metrics}`); assert.ok(result.footer);
      await evaluate(`document.querySelector('.motionx-footer').scrollIntoView({ behavior: 'instant', block: 'start' })`); await pause(200);
      const footerFits = await evaluate(`Array.from(document.querySelectorAll('.motionx-footer input, .motionx-footer form button')).every(element => { const box = element.getBoundingClientRect(); return box.left >= 0 && box.right <= innerWidth; })`);
      assert.ok(footerFits, `Footer form fits ${width}px`);
      const screenshot = await send('Page.captureScreenshot', { format: 'png' }); const folder = path.resolve(__dirname, '../../..', 'node_modules/.cache/mobile-verification'); fs.mkdirSync(folder, { recursive: true }); fs.writeFileSync(path.join(folder, `footer-${width}.png`), Buffer.from(screenshot.data, 'base64'));
      console.log(`PASS ${width}px: page fits viewport, comparison scrolls, footer form fits`);
    }
  } finally { socket.close(); await fetch(`http://127.0.0.1:9222/json/close/${page.id}`); }
})().catch(error => { console.error(error); process.exitCode = 1; });
