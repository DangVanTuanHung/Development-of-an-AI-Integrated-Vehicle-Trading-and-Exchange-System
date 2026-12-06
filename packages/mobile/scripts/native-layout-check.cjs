// Preview the actual React Native screens through Expo's web renderer.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
(async () => {
  const page = await (await fetch('http://127.0.0.1:9222/json/new?about:blank', { method: 'PUT' })).json();
  const socket = new WebSocket(page.webSocketDebuggerUrl); await new Promise(resolve => socket.addEventListener('open', resolve, { once: true }));
  let nextId = 0; const pending = new Map(); const errors = [];
  socket.addEventListener('message', event => { const value = JSON.parse(event.data); if (value.method === 'Runtime.exceptionThrown') errors.push(value.params.exceptionDetails.exception?.description || value.params.exceptionDetails.text); const callback = pending.get(value.id); if (callback) { pending.delete(value.id); value.error ? callback.reject(value.error) : callback.resolve(value.result); } });
  const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++nextId; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); });
  socket.addEventListener('message', event => { const value = JSON.parse(event.data); if (value.method === 'Fetch.requestPaused') { const html = '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#root{height:100%;margin:0;display:flex;flex:1}body{overflow:hidden}</style></head><body><div id="root"></div><script src="/packages/mobile/scripts/messages-preview.tsx.bundle?platform=web&dev=true&lazy=true"></script></body></html>'; void send('Fetch.fulfillRequest', { requestId: value.params.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'text/html' }], body: Buffer.from(html).toString('base64') }); } });
  const evaluate = async expression => { const result = await send('Runtime.evaluate', { expression, returnByValue: true }); if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails)); return result.result.value; };
  const folder = path.resolve(__dirname, '../../..', 'node_modules/.cache/mobile-verification'); fs.mkdirSync(folder, { recursive: true });
  const screenshot = async name => { const result = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(folder, name), Buffer.from(result.data, 'base64')); };
  try {
    await send('Page.enable'); await send('Runtime.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await send('Page.navigate', { url: 'http://127.0.0.1:8082/' });
    for (let i = 0; i < 100; i++) { if (await evaluate(`document.body?.innerText?.includes('Lướt xe chất.')`)) break; if (errors.length) throw new Error(errors.join('\n')); await pause(250); }
    assert.ok(await evaluate(`document.body.innerText.includes('Lướt xe chất.')`), 'Native home hero renders');
    await pause(1500); assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), 'Native home fits 390px'); await screenshot('native-home-390.png');
    await evaluate(`document.querySelector('[aria-label="Mở menu"]').click()`); await pause(300); assert.ok(await evaluate(`document.body.innerText.includes('Lịch xem xe')`)); await screenshot('native-menu-390.png');
    const listings = await (await fetch('http://127.0.0.1:5173/api/v1/marketplace/listings')).json(); const vehicle = listings[0];
    const photo = await fetch('http://127.0.0.1:5173' + vehicle.imageUrl); const photoUri = 'data:image/webp;base64,' + Buffer.from(await photo.arrayBuffer()).toString('base64');
    const fixtures = { conversations: [{ publicId: 'preview', otherName: 'Nguyễn Minh Anh', listingTitle: vehicle.title, listingPublicId: vehicle.publicId, listingPrice: vehicle.price, listingImageUrl: photoUri, unreadCount: 0, otherPhone: '0900000000' }], messages: [
      { publicId: 'image', senderId: 2, senderName: 'Minh Anh', messageType: 'IMAGE', attachmentUrl: photoUri, fileName: 'anh-xe.jpg', createdAt: '2026-11-16T06:00:00Z' },
      { publicId: 'location', senderId: 2, senderName: 'Minh Anh', messageType: 'LOCATION', latitude: '10.7769', longitude: '106.7009', createdAt: '2026-11-16T06:01:00Z' },
      { publicId: 'text', senderId: 1, senderName: 'Bạn', messageType: 'TEXT', content: 'Chiều nay mình ghé xem xe nhé!', read: true, createdAt: '2026-11-16T06:02:00Z' }
    ] };
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `const fixtures=${JSON.stringify(fixtures)}; const originalFetch=window.fetch; window.fetch=(url,options)=>{const target=String(url);if(target.includes('/api/v1/marketplace/conversations')) {const data=target.includes('/messages')?fixtures.messages:target.includes('/typing')?{typing:false}:fixtures.conversations;return Promise.resolve(new Response(JSON.stringify(data),{status:200,headers:{'Content-Type':'application/json'}}));}return originalFetch(url,options);};` });
    await send('Fetch.enable', { patterns: [{ urlPattern: '*:8082/__native_messages_preview', requestStage: 'Request' }] });
    await send('Page.navigate', { url: 'http://127.0.0.1:8082/__native_messages_preview' });
    for (let i = 0; i < 100; i++) { if (await evaluate(`document.body?.innerText?.includes('Chiều nay mình ghé xem xe nhé!')`)) break; if (errors.length) throw new Error(errors.join('\n')); await pause(250); }
    assert.ok(await evaluate(`document.body.innerText.includes('Đã xem')`), 'Messages show read receipts');
    for (let i = 0; i < 40; i++) { if (await evaluate(`Array.from(document.images).every(image => image.complete && image.naturalWidth > 0)`)) break; await pause(250); }
    await pause(1000);
    await screenshot('native-messages-390.png');
    assert.equal(errors.length, 0, errors.join('\n')); console.log('PASS native home, menu, and messaging render at 390px without runtime errors');
  } finally { socket.close(); await fetch(`http://127.0.0.1:9222/json/close/${page.id}`); }
})().catch(error => { console.error(error); process.exitCode = 1; });
