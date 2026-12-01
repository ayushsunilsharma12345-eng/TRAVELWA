import { Counter, Gauge, Histogram, Registry } from 'prom-client';

export const registry = new Registry();

export const PENDING_KEY = 'route_searches_pending';

export const httpTotal = new Counter({
  name: 'http_requests_total',
  help: 'Total HTTP requests served by Elysia API',
  labelNames: ['method', 'route', 'status'],
  registers: [registry],
});

export const httpDuration = new Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request latency histogram',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.002, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2],
  registers: [registry],
});

export const computeDuration = new Histogram({
  name: 'route_compute_duration_seconds',
  help: 'Worker route optimization computation duration',
  buckets: [0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1],
  registers: [registry],
});

export const cacheHits = new Counter({
  name: 'route_cache_hits_total',
  help: 'Total Dragonfly route cache hits',
  registers: [registry],
});

export const cacheMisses = new Counter({
  name: 'route_cache_misses_total',
  help: 'Total Dragonfly route cache misses',
  registers: [registry],
});

export const wsConnections = new Gauge({
  name: 'ws_connections_active',
  help: 'Active authenticated WebSocket connections',
  registers: [registry],
});

export const pendingGauge = new Gauge({
  name: 'route_searches_pending',
  help: 'Pending route searches awaiting worker completion',
  registers: [registry],
});

export const scrapedRecords = new Counter({
  name: 'scraper_records_total',
  help: 'Total bus timetable rows scraped by Playwright',
  registers: [registry],
});

export const scrapeRuns = new Counter({
  name: 'scraper_runs_total',
  help: 'Playwright scrape execution outcomes',
  labelNames: ['outcome'],
  registers: [registry],
});
