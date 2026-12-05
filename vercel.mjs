const configuredBackend = process.env.MOTIONX_BACKEND_ORIGIN?.trim();
if (process.env.VERCEL_ENV === 'production' && !configuredBackend) {
  throw new Error('Set MOTIONX_BACKEND_ORIGIN to the Render backend HTTPS URL before deploying.');
}
let backend;

if (configuredBackend) {
  const url = new URL(configuredBackend);
  if (url.protocol !== 'https:' || url.pathname !== '/' || url.search || url.hash || url.username || url.password) {
    throw new Error('MOTIONX_BACKEND_ORIGIN must be the HTTPS origin of the Spring Boot service.');
  }
  backend = url.origin;
}

export const config = {
  framework: 'vite',
  buildCommand: 'npm run build:web',
  outputDirectory: 'packages/web/dist',
  headers: [{ source: '/index.html', headers: [{ key: 'Cache-Control', value: 'no-store' }] }],
  rewrites: [
    ...(backend ? [{ source: '/api/v1/:path*', destination: `${backend}/api/v1/:path*` }] : []),
    { source: '/((?!api(?:/|$)).*)', destination: '/index.html' },
  ],
};
