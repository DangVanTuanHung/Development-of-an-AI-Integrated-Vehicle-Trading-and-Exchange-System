import assert from 'node:assert/strict';

const base = new URL(process.argv[2] || 'http://127.0.0.1:8180');
const get = path => fetch(new URL(path, base), { signal: AbortSignal.timeout(15000) });
for (const path of ['/', '/auth', '/profile', '/listing/deployment-route-check']) {
  const response = await get(path);
  assert.equal(response.status, 200, `SPA route ${path}`);
  assert.match(response.headers.get('content-type'), /text\/html/);
}
const html = await (await get('/')).text();
const script = html.match(/src="([^"]+\.js)"/)[1];
assert.equal((await get(script)).status, 200, 'Production JS asset must load');
const index = await get('/index.html');
assert.match(index.headers.get('cache-control'), /no-store/, 'New releases must not use a stale entry point');
const health = await get('/api/v1/health/ready');
assert.equal(health.status, 200);
assert.equal((await health.json()).status, 'UP');
for (const path of ['/marketplace/categories', '/marketplace/brands', '/marketplace/listings']) {
  const response = await get('/api/v1' + path);
  assert.equal(response.status, 200, path);
  assert.ok(Array.isArray(await response.json()), path + ' must return JSON, not the SPA');
}
for (const path of ['/notifications', '/admin/accounts', '/marketplace/seller/listings']) {
  const response = await get('/api/v1' + path);
  assert.ok([401, 403].includes(response.status), path + ' must require authentication');
}
if (process.env.SMOKE_ADMIN_USERNAME && process.env.SMOKE_ADMIN_PASSWORD) {
  const login = await fetch(new URL('/api/v1/auth/login/enhanced', base), {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ usernameOrEmail: process.env.SMOKE_ADMIN_USERNAME, password: process.env.SMOKE_ADMIN_PASSWORD }),
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(login.status, 200, 'Bootstrap admin login');
  const { token } = await login.json();
  assert.ok(token);
  const authGet = path => fetch(new URL('/api/v1' + path, base), { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15000) });
  const profile = await (await authGet('/auth/profile')).json();
  assert.ok(profile.roles.includes('ADMIN'));
  const items = await (await authGet('/notifications')).json();
  const count = await (await authGet('/notifications/unread-count')).json();
  assert.equal(count.unreadCount, items.filter(item => !item.read).length);
  assert.equal((await authGet('/admin/accounts')).status, 200);
}
console.log('PASS deployment smoke: SPA routes, assets, fresh HTML, gateway API, readiness, protected endpoints' + (process.env.SMOKE_ADMIN_USERNAME ? ', admin login and notification count' : ''));
