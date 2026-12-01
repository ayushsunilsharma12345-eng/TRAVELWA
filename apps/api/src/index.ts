import { cors } from '@elysiajs/cors';
import { staticPlugin } from '@elysiajs/static';
import { Elysia } from 'elysia';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.ts';
import { pingDatabase } from './db/client.ts';
import { connectProducer, ensureTopics, isRedpandaEnabled, registerLocalWorker } from './kafka.ts';
import { httpDuration, httpTotal, registry } from './metrics.ts';
import { redis } from './redis.ts';
import { adminRoutes } from './routes/admin.ts';
import { authRoutes } from './routes/auth.ts';
import { fixtureRoutes } from './routes/fixtures.ts';
import { routeRoutes, routeSocket, savedRoutes } from './routes/routes.ts';
import { getProviders } from './services/registry.ts';
import { handleRouteJob } from './worker.ts';

if (isRedpandaEnabled()) {
  await ensureTopics();
  await connectProducer();
} else {
  registerLocalWorker(handleRouteJob);
}

const reqStart = new WeakMap<Request, number>();
const allowedOrigins = Array.from(
  new Set([config.webUrl, config.appUrl, 'http://localhost:3000', 'http://127.0.0.1:3000']),
);

const app = new Elysia()
  .use(
    cors({
      origin: allowedOrigins,
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
  )
  .onRequest(({ request }) => {
    reqStart.set(request, performance.now());
  })
  .onAfterResponse({ as: 'global' }, ({ request, set, route, responseValue }) => {
    if (route === '/metrics') return;
    const customStatus =
      (responseValue as { code?: number } | undefined)?.code ??
      (responseValue instanceof Response ? responseValue.status : undefined);
    const code = customStatus ?? set.status ?? 200;
    const labels = { method: request.method, route: route || 'unmatched', status: String(code) };
    const startedAt = reqStart.get(request);
    httpTotal.inc(labels);
    if (startedAt !== undefined) {
      httpDuration.observe(labels, (performance.now() - startedAt) / 1000);
    }
  })

  .get('/health', async () => {
    const [pg, rd] = await Promise.allSettled([pingDatabase(), redis.ping()]);
    return {
      ok: pg.status === 'fulfilled' && rd.status === 'fulfilled',
      postgres: pg.status === 'fulfilled' ? pg.value : 'error',
      dragonfly: rd.status === 'fulfilled' ? rd.value : 'error',
    };
  })

  .get('/metrics', async ({ set }) => {
    set.headers['content-type'] = registry.contentType;
    return registry.metrics();
  })

  .get('/providers', async () => ({
    providers: (await getProviders()).map((p) => ({ name: p.name, mode: p.mode, source: p.source })),
  }))

  .use(authRoutes)
  .use(routeRoutes)
  .use(savedRoutes)
  .use(routeSocket)
  .use(adminRoutes)
  .use(fixtureRoutes);

// In standalone production mode (`npm start`), serve built SolidStart client assets if present
const clientDist = path.resolve(process.cwd(), 'dist/client');
if (fs.existsSync(clientDist)) {
  app.use(
    staticPlugin({
      assets: clientDist,
      prefix: '/',
    }),
  );
}

app.listen({ port: config.port, hostname: '0.0.0.0' });
console.log(`Elysia (Bun) API + WS listening on http://0.0.0.0:${app.server?.port}`);

export type App = typeof app;
