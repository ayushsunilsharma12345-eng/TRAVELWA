import { createHash } from 'node:crypto';
import { config } from './config.ts';
import { cacheHits, cacheMisses } from './metrics.ts';
import { redis } from './redis.ts';
import type { RouteResult, SearchQuery, Weights } from './services/types.ts';

let runtimeDisableCache = config.disableCache;
let hitCount = 0;
let missCount = 0;
const hitDurations: number[] = [];
const computeDurations: number[] = [];

export const isCacheEnabled = () => !runtimeDisableCache;
export const setCacheEnabled = (enabled: boolean) => {
  runtimeDisableCache = !enabled;
};

export const recordHitLatency = (ms: number) => hitDurations.push(ms);
export const recordComputeLatency = (ms: number) => computeDurations.push(ms);

export function getCacheStats() {
  const total = hitCount + missCount;
  const avg = (arr: number[]) =>
    arr.length === 0 ? 0 : Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10;
  return {
    enabled: !runtimeDisableCache,
    hits: hitCount,
    misses: missCount,
    hitRate: total === 0 ? 0 : Math.round((hitCount / total) * 1000) / 10,
    avgCacheMs: avg(hitDurations),
    avgComputeMs: avg(computeDurations),
    keys: redis.listRouteKeys(),
  };
}

export async function clearCache(): Promise<void> {
  await redis.flushRoutes();
  hitCount = 0;
  missCount = 0;
  hitDurations.length = 0;
  computeDurations.length = 0;
}

export const routeCacheKey = (q: SearchQuery, w: Weights) =>
  'route:' +
  createHash('sha1')
    .update(JSON.stringify([q.origin, q.destination, q.date, w.time, w.cost, w.co2, w.transfers]))
    .digest('hex');

export async function getCachedRoute(key: string, track = true): Promise<RouteResult | null> {
  if (runtimeDisableCache) {
    if (track) {
      cacheMisses.inc();
      missCount++;
    }
    return null;
  }
  const raw = await redis.get(key);
  if (raw) {
    if (track) {
      cacheHits.inc();
      hitCount++;
    }
    return JSON.parse(raw) as RouteResult;
  }
  if (track) {
    cacheMisses.inc();
    missCount++;
  }
  return null;
}

export const setCachedRoute = (key: string, value: RouteResult, ttlSeconds: number) =>
  runtimeDisableCache ? Promise.resolve(null) : redis.set(key, JSON.stringify(value), 'EX', ttlSeconds);

export const resultKey = (searchId: string) => `result:${searchId}`;
export const storeResult = (searchId: string, value: RouteResult) =>
  redis.set(resultKey(searchId), JSON.stringify(value), 'EX', 3600);

export async function loadResult(searchId: string): Promise<RouteResult | null> {
  const raw = await redis.get(resultKey(searchId));
  return raw ? (JSON.parse(raw) as RouteResult) : null;
}
