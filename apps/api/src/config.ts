import { randomBytes } from 'node:crypto';

const ephemeralJwtSecret = randomBytes(32).toString('hex');

export const TOPICS = {
  routeRequests: 'route-requests',
} as const;

export const CHANNELS = {
  routeDone: 'route-done',
} as const;

export const config = {
  port: Number(process.env.API_PORT || process.env.PORT || 3001),
  workerMetricsPort: Number(process.env.WORKER_METRICS_PORT || 3100),
  appUrl: process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL' ? process.env.APP_URL : 'http://localhost:3000',
  webUrl: process.env.WEB_URL || 'http://localhost:3000',
  jwtSecret: process.env.JWT_SECRET || ephemeralJwtSecret,
  databaseUrl: process.env.DATABASE_URL || '',
  redisUrl: process.env.REDIS_URL || '',
  kafkaBrokers: (process.env.KAFKA_BROKERS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  githubClientId: process.env.GITHUB_CLIENT_ID || '',
  githubClientSecret: process.env.GITHUB_CLIENT_SECRET || '',
  enableScraper: process.env.ENABLE_SCRAPER !== 'false',
  scraperBaseUrl: process.env.SCRAPER_BASE_URL || `http://127.0.0.1:${process.env.API_PORT || process.env.PORT || 3001}`,
  routeCacheTtl: Number(process.env.ROUTE_CACHE_TTL || 300),
  disableCache: process.env.DISABLE_CACHE === 'true',
};
