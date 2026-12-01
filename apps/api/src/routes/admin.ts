import { Elysia, t } from 'elysia';
import { authPlugin } from '../auth/rbac.ts';
import { clearCache, getCacheStats, setCacheEnabled } from '../cache.ts';
import { isPostgresEnabled, repo } from '../db/client.ts';
import { isRedpandaEnabled } from '../kafka.ts';
import { registry } from '../metrics.ts';
import { isDragonflyEnabled } from '../redis.ts';
import { getProviders } from '../services/registry.ts';

export const adminRoutes = new Elysia({ prefix: '/api/admin' })
  .use(authPlugin)

  .get('/telemetry', async () => {
    const [providers, cache, recentSearches, metricsProm] = await Promise.all([
      getProviders(),
      Promise.resolve(getCacheStats()),
      repo.listRecentSearches(12),
      registry.metrics(),
    ]);

    return {
      infrastructure: {
        runtime: 'Bun + Elysia',
        frontend: 'SolidStart + SolidJS + Tailwind CSS + GSAP + Three.js',
        database: isPostgresEnabled() ? 'Neon (Serverless Postgres) via Drizzle ORM' : 'Drizzle Schema (in-memory fallback; set DATABASE_URL for Neon)',
        cache: isDragonflyEnabled() ? 'Dragonfly (ioredis)' : 'In-process TTL + Pub/Sub (set REDIS_URL for Dragonfly)',
        queue: isRedpandaEnabled() ? 'Redpanda (KafkaJS)' : 'Async microtask worker (set KAFKA_BROKERS for Redpanda)',
      },
      cache,
      providers: providers.map((p) => ({
        name: p.name,
        mode: p.mode,
        source: p.source,
        coverage: p.coverage,
        avgSpeedKmh: p.avgSpeedKmh,
        co2PerKmKg: p.co2PerKmKg,
        directOnly: p.directOnly,
      })),
      recentSearches: recentSearches.map((s) => ({
        id: s.id,
        origin: s.origin,
        destination: s.destination,
        date: s.date,
        status: s.status,
        computeMs: s.computeMs,
        cacheKey: s.cacheKey,
      })),
      prometheusPreview: metricsProm.split('\n').slice(0, 32).join('\n'),
    };
  })

  .post(
    '/cache/toggle',
    ({ body, user, status }) => {
      if (!user) return status(401, { error: 'Authentication required' });
      if (user.role !== 'admin') return status(403, { error: 'Admin role required to toggle global cache' });
      setCacheEnabled(body.enabled);
      return { enabled: body.enabled };
    },
    { body: t.Object({ enabled: t.Boolean() }) },
  )

  .post('/cache/clear', async ({ user, status }) => {
    if (!user) return status(401, { error: 'Authentication required' });
    if (user.role !== 'admin') return status(403, { error: 'Admin role required to flush cache' });
    await clearCache();
    return { cleared: true };
  });
