const assert = require('node:assert/strict');
const base = process.env.MOTIONX_WEB_URL || 'http://127.0.0.1:5173';
async function api(path, body) { const response = await fetch(`${base}/api/v1${path}`, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(105000) }); const value = await response.json(); assert.ok(response.ok, `${path}: ${response.status} ${JSON.stringify(value).slice(0,200)}`); return value; }
(async () => {
  const listings = await api('/marketplace/listings'); assert.ok(listings.length >= 2);
  const first = listings[0]; const second = listings.find(item => item.publicId !== first.publicId && item.categoryId === first.categoryId); assert.ok(second);
  const ids = [first.publicId, second.publicId];
  const comparison = await api('/marketplace/comparisons?ids=' + ids.join(',')); assert.equal(comparison.listings.length, 2); console.log('PASS live listing comparison API');
  const answer = await api('/chatbot/ask', { message: 'Hướng dẫn đăng bán xe', chatId: 'mobile-smoke-' + Date.now(), page: '/chatbot' }); assert.ok(answer.answer?.length); console.log('PASS live chatbot API');
  const analysis = await api('/marketplace/comparisons/analyze', { listingIds: ids, needs: 'Đi làm mỗi ngày, ưu tiên giá phù hợp', priority: 'BALANCED', budget: 60000000 }); assert.equal(analysis.comparison.listings.length, 2); assert.ok(analysis.statusMessage); console.log('PASS live comparison analysis API (AI available: ' + analysis.aiUsed + ')');
})().catch(error => { console.error(error); process.exitCode = 1; });
