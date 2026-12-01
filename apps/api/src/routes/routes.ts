import { Elysia, t } from 'elysia';
import { authPlugin } from '../auth/rbac.ts';
import {
  getCachedRoute,
  loadResult,
  recordHitLatency,
  routeCacheKey,
  storeResult,
} from '../cache.ts';
import { CHANNELS } from '../config.ts';
import { repo } from '../db/client.ts';
import { publishRouteRequest } from '../kafka.ts';
import { PENDING_KEY, pendingGauge, wsConnections } from '../metrics.ts';
import { newSubscriber, redis } from '../redis.ts';
import { CITIES, normalizeCity } from '../services/cities.ts';
import { DEFAULT_WEIGHTS } from '../services/optimizer.ts';
import type { RouteResult } from '../services/types.ts';

const weightsSchema = t.Object({
  time: t.Number({ minimum: 0, maximum: 1 }),
  cost: t.Number({ minimum: 0, maximum: 1 }),
  co2: t.Number({ minimum: 0, maximum: 1 }),
  transfers: t.Number({ minimum: 0, maximum: 1 }),
});

export const routeRoutes = new Elysia({ prefix: '/api/routes' })
  .use(authPlugin)
  .get('/cities', () => ({ cities: Object.values(CITIES).map((c) => c.name) }))

  .onBeforeHandle(({ user, status, request }) => {
    if (new URL(request.url).pathname.endsWith('/cities')) return;
    if (!user) return status(401, { error: 'Authentication required' });
  })

  .post(
    '/search',
    async ({ body, user, status }) => {
      const t0 = performance.now();
      const origin = normalizeCity(body.origin);
      const destination = normalizeCity(body.destination);
      if (!origin || !destination) {
        return status(400, { error: 'Unknown city', supported: Object.keys(CITIES) });
      }
      if (origin === destination) {
        return status(400, { error: 'Origin and destination must differ' });
      }

      const weights = body.weights ?? DEFAULT_WEIGHTS;
      const query = { origin, destination, date: body.date };
      const key = routeCacheKey(query, weights);
      const searchId = crypto.randomUUID();

      const cached = await getCachedRoute(key);
      if (cached) {
        const hitMs = Math.max(0.2, Math.round((performance.now() - t0) * 10) / 10);
        recordHitLatency(hitMs);
        await repo.insertSearch({
          id: searchId,
          userId: user!.id,
          origin,
          destination,
          date: body.date,
          prefs: weights,
          cacheKey: key,
          status: 'done',
          computeMs: 0,
          completedAt: new Date(),
        });
        await storeResult(searchId, cached);
        return { searchId, status: 'done' as const, cached: true, cacheKey: key, result: cached };
      }

      await repo.insertSearch({
        id: searchId,
        userId: user!.id,
        origin,
        destination,
        date: body.date,
        prefs: weights,
        cacheKey: key,
      });
      await redis.incr(PENDING_KEY);
      pendingGauge.inc();
      await publishRouteRequest({
        searchId,
        query,
        weights,
        cacheKey: key,
        enqueuedAt: Date.now(),
      });

      if (process.env.VERCEL === '1') {
        const inlineResult = await loadResult(searchId);
        if (inlineResult) {
          return { searchId, status: 'done' as const, cached: false, cacheKey: key, result: inlineResult };
        }
      }

      return status(202, { searchId, status: 'pending' as const, cached: false, cacheKey: key });
    },
    {
      body: t.Object({
        origin: t.String({ minLength: 2 }),
        destination: t.String({ minLength: 2 }),
        date: t.String({ pattern: '^\\d{4}-\\d{2}-\\d{2}$' }),
        weights: t.Optional(weightsSchema),
      }),
    },
  )

  .get(
    '/:id',
    async ({ params, user, status }) => {
      const row = await repo.findSearchById(params.id);
      if (!row) return status(404, { error: 'Search not found' });
      if (row.userId !== user!.id && user!.role !== 'admin') {
        return status(403, { error: 'Not your search' });
      }
      if (row.status === 'failed') return { searchId: row.id, status: 'failed' as const };

      const result: RouteResult | null = await loadResult(row.id);
      if (result) return { searchId: row.id, status: 'done' as const, result };
      if (row.status === 'done') {
        const stored = await repo.getStoredResult(row.id);
        if (stored) return { searchId: row.id, status: 'done' as const, result: stored as RouteResult };
      }
      return { searchId: row.id, status: 'pending' as const };
    },
    { params: t.Object({ id: t.String({ format: 'uuid' }) }) },
  );

export const savedRoutes = new Elysia({ prefix: '/api/saved' })
  .use(authPlugin)
  .onBeforeHandle(({ user, status }) => {
    if (!user) return status(401, { error: 'Authentication required' });
  })
  .get('/', async ({ user }) => {
    const items = await repo.listSavedTrips(user!.id);
    return { trips: items };
  })
  .post(
    '/',
    async ({ body, user }) => {
      const created = await repo.saveTrip({
        userId: user!.id,
        origin: body.origin,
        destination: body.destination,
        date: body.date,
        optionId: body.optionId,
        payload: body.payload,
      });
      return { trip: created };
    },
    {
      body: t.Object({
        origin: t.String(),
        destination: t.String(),
        date: t.String(),
        optionId: t.String(),
        payload: t.Any(),
      }),
    },
  )
  .delete(
    '/:id',
    async ({ params, user, status }) => {
      const ok = await repo.deleteSavedTrip(user!.id, params.id);
      if (!ok) return status(404, { error: 'Saved trip not found' });
      return { ok: true };
    },
    { params: t.Object({ id: t.String({ format: 'uuid' }) }) },
  );

// WebSocket push via Dragonfly pub/sub
type Sock = { id: string; send: (data: string) => unknown };
const sockets = new Map<string, Map<string, Sock>>();
const authedSockets = new Set<string>();

let subscribed = false;
function ensureSubscriber() {
  if (subscribed) return;
  subscribed = true;
  const sub = newSubscriber();
  sub.subscribe(CHANNELS.routeDone);
  sub.on('message', async (_channel, payload) => {
    const { searchId, status } = JSON.parse(payload) as { searchId: string; status?: 'done' | 'failed' };
    const group = sockets.get(searchId);
    if (!group) return;

    if (status === 'failed') {
      const msg = JSON.stringify({ searchId, status: 'failed' });
      for (const s of group.values()) s.send(msg);
      sockets.delete(searchId);
      return;
    }

    const result = await loadResult(searchId);
    if (!result) return;
    const msg = JSON.stringify({ searchId, status: 'done', result });
    for (const s of group.values()) s.send(msg);
    sockets.delete(searchId);
  });
}

export const routeSocket = new Elysia()
  .use(authPlugin)
  .ws('/ws/routes/:id', {
    params: t.Object({ id: t.String({ format: 'uuid' }) }),
    query: t.Object({ token: t.String() }),
    async open(ws) {
      const payload = await ws.data.jwt.verify(ws.data.query.token);
      if (!payload) {
        ws.send(JSON.stringify({ error: 'Unauthorized' }));
        ws.close();
        return;
      }
      ensureSubscriber();
      authedSockets.add(ws.id);
      wsConnections.inc();

      const searchId = ws.data.params.id;
      if (!sockets.has(searchId)) sockets.set(searchId, new Map());
      sockets.get(searchId)!.set(ws.id, ws as unknown as Sock);

      const existing = await loadResult(searchId);
      if (existing) {
        ws.send(JSON.stringify({ searchId, status: 'done', result: existing }));
        const g = sockets.get(searchId);
        g?.delete(ws.id);
        if (g?.size === 0) sockets.delete(searchId);
        return;
      }

      const row = await repo.findSearchById(searchId);
      if (row?.status === 'failed') {
        ws.send(JSON.stringify({ searchId, status: 'failed' }));
        const g = sockets.get(searchId);
        g?.delete(ws.id);
        if (g?.size === 0) sockets.delete(searchId);
      }
    },
    close(ws) {
      if (authedSockets.delete(ws.id)) wsConnections.dec();
      const g = sockets.get(ws.data.params.id);
      if (g) {
        g.delete(ws.id);
        if (g.size === 0) sockets.delete(ws.data.params.id);
      }
    },
  });
