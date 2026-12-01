import { createMiddleware } from '@solidjs/start/middleware';
import { createApiApp, initApiRuntime } from '../../apps/api/src/app';

const API_PREFIXES = ['/api/', '/auth/', '/health', '/metrics', '/providers', '/demo/'];

let readyApp: ReturnType<typeof createApiApp> | null = null;
let initPromise: Promise<void> | null = null;

async function getApiApp() {
  if (!initPromise) {
    initPromise = initApiRuntime();
  }
  await initPromise;
  if (!readyApp) {
    readyApp = createApiApp();
  }
  return readyApp;
}

export default createMiddleware({
  onRequest: async (event) => {
    const pathname = new URL(event.request.url).pathname;
    if (!API_PREFIXES.some((p) => pathname === p || pathname.startsWith(p))) {
      return;
    }
    const app = await getApiApp();
    return app.fetch(event.request);
  },
});
