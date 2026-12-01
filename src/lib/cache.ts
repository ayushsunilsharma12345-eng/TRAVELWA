import { computeRoutes } from './providers';
import type { CacheStats, RouteResult, SearchQuery, SearchResponse, Weights } from './types';

const cacheStore = new Map<string, RouteResult>();
let cacheEnabled = true;
let hits = 0;
let misses = 0;
const cacheDurations: number[] = [];
const computeDurations: number[] = [];

export function routeCacheKey(q: SearchQuery, w: Weights): string {
  const raw = JSON.stringify([
    q.origin,
    q.destination,
    q.date,
    Number(w.time.toFixed(2)),
    Number(w.cost.toFixed(2)),
    Number(w.co2.toFixed(2)),
    Number(w.transfers.toFixed(2)),
  ]);
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return 'route:' + (hash >>> 0).toString(16).padStart(8, '0');
}

export function getCacheStats(): CacheStats {
  const total = hits + misses;
  const avg = (arr: number[]) =>
    arr.length === 0 ? 0 : Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10;

  return {
    enabled: cacheEnabled,
    entries: cacheStore.size,
    hits,
    misses,
    hitRate: total === 0 ? 0 : Math.round((hits / total) * 1000) / 10,
    avgCacheMs: avg(cacheDurations),
    avgComputeMs: avg(computeDurations),
  };
}

export function setCacheEnabled(enabled: boolean): void {
  cacheEnabled = enabled;
}

export function clearRouteCache(): void {
  cacheStore.clear();
  hits = 0;
  misses = 0;
  cacheDurations.length = 0;
  computeDurations.length = 0;
}

export function getCachedEntries(): Array<{ key: string; query: SearchQuery; topScore: number; optionsCount: number }> {
  return Array.from(cacheStore.entries()).map(([key, res]) => ({
    key,
    query: res.query,
    topScore: res.options[0]?.score ?? 0,
    optionsCount: res.options.length,
  }));
}

export function executeRouteSearch(query: SearchQuery, weights: Weights): SearchResponse {
  const t0 = performance.now();
  const key = routeCacheKey(query, weights);
  const searchId = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

  if (cacheEnabled) {
    const cached = cacheStore.get(key);
    if (cached) {
      const elapsed = Math.max(0.2, Math.round((performance.now() - t0) * 10) / 10);
      hits++;
      cacheDurations.push(elapsed);
      return {
        searchId,
        status: 'done',
        cached: true,
        computeMs: elapsed,
        cacheKey: key,
        result: cached,
      };
    }
  }

  misses++;
  const result = computeRoutes(query, weights);
  if (cacheEnabled) {
    cacheStore.set(key, result);
  }
  const elapsed = Math.max(1.2, Math.round((performance.now() - t0) * 10) / 10);
  computeDurations.push(elapsed);

  return {
    searchId,
    status: 'done',
    cached: false,
    computeMs: elapsed,
    cacheKey: key,
    result,
  };
}
