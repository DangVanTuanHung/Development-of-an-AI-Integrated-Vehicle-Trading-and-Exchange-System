const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  const page = await (await fetch('http://127.0.0.1:9222/json/new?about:blank', { method: 'PUT' })).json();
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(resolve => socket.addEventListener('open', resolve, { once: true }));
  let nextId = 0;
  const pending = new Map();
  const errors = [];
  socket.addEventListener('message', event => {
    const value = JSON.parse(event.data);
    if (value.method === 'Runtime.exceptionThrown') errors.push(value.params.exceptionDetails.exception?.description || value.params.exceptionDetails.text);
    const callback = pending.get(value.id);
    if (callback) { pending.delete(value.id); value.error ? callback.reject(value.error) : callback.resolve(value.result); }
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true });
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  const waitFor = async expression => {
    for (let i = 0; i < 100; i++) {
      if (await evaluate(expression)) return;
      if (errors.length) throw new Error(errors.join('\n'));
      await pause(300);
    }
    throw new Error(`Timed out: ${expression}`);
  };
  const folder = path.resolve(__dirname, '../../..', 'node_modules/.cache/mobile-verification');
  fs.mkdirSync(folder, { recursive: true });
  const screenshot = async name => {
    const result = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(folder, name), Buffer.from(result.data, 'base64'));
  };
  try {
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `const realFetch = window.fetch; window.fetch = (url, options) => String(url).includes('/api/v1/chatbot/ask') ? Promise.resolve(new Response(JSON.stringify({ answer: 'Chào bạn! Mình có thể gợi ý xe theo ngân sách và nhu cầu đi lại.', recommendations: [{ name: 'Xe điện MOTIONX', slug: 'preview', price: 30000000, reason: 'Phù hợp đi làm hằng ngày.' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } })) : realFetch(url, options);` });
    await send('Page.navigate', { url: 'http://127.0.0.1:8082/' });
    await waitFor(`document.body?.innerText?.includes('Lướt xe chất.')`);
    await screenshot('native-chatbot-entry-390.png');
    await evaluate(`document.querySelector('[aria-label="Trợ lý AI"]').click()`);
    await waitFor(`document.body?.innerText?.includes('Tìm chiếc xe hợp với bạn')`);
    await pause(500);
    assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), 'chat fits 390px');
    await screenshot('native-chatbot-390.png');
    await evaluate(`document.querySelector('[aria-label="Điền nhu cầu tư vấn"]').click()`);
    await waitFor(`document.body?.innerText?.includes('Tư vấn theo nhu cầu')`);
    await pause(300);
    assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), 'form fits 390px');
    await screenshot('native-chatbot-form-390.png');
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 700, deviceScaleFactor: 1, mobile: true });
    await pause(300);
    assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), 'form fits 320px');
    await screenshot('native-chatbot-form-320.png');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await evaluate(`document.querySelector('[aria-label="Đóng form tư vấn"]').click()`);
    await evaluate(`document.querySelector('[aria-label="Câu hỏi của bạn"]').focus()`);
    await send('Input.insertText', { text: 'xin chào' });
    await evaluate(`document.querySelector('[aria-label="Gửi câu hỏi"]').click()`);
    await waitFor(`document.body?.innerText?.includes('Chào bạn!')`);
    await pause(300);
    assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), 'chat answer fits 390px');
    await screenshot('native-chatbot-answer-390.png');
    assert.equal(errors.length, 0, errors.join('\n'));
    console.log('PASS native chatbot, form, and answer fit 390px and 320px without runtime errors');
  } finally {
    socket.close();
    await fetch(`http://127.0.0.1:9222/json/close/${page.id}`);
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
