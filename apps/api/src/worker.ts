import { getCachedRoute, recordComputeLatency, setCachedRoute, storeResult } from './cache.ts';
import { CHANNELS, config, TOPICS } from './config.ts';
import { repo } from './db/client.ts';
import { ensureTopics, isRedpandaEnabled, kafka, type RouteRequestMessage } from './kafka.ts';
import { computeDuration, PENDING_KEY, pendingGauge, registry } from './metrics.ts';
import { redis } from './redis.ts';
import { getProviders } from './services/registry.ts';
import { computeRoutes } from './services/search.ts';

export async function handleRouteJob(msg: RouteRequestMessage): Promise<void> {
  const stop = computeDuration.startTimer();
  const t0 = performance.now();
  try {
    let result = await getCachedRoute(msg.cacheKey, false);
    if (!result) {
      result = await computeRoutes(msg.query, await getProviders(), msg.weights);
      await setCachedRoute(msg.cacheKey, result, config.routeCacheTtl);
    }
    await storeResult(msg.searchId, result);
    const computeMs = Math.max(1, Math.round(performance.now() - t0));
    recordComputeLatency(Math.round((performance.now() - t0) * 10) / 10);

    await repo.markSearchDone(msg.searchId, computeMs, result);
    await redis.publish(CHANNELS.routeDone, JSON.stringify({ searchId: msg.searchId, status: 'done' }));
  } catch (err) {
    console.error('route computation failed', msg.searchId, err);
    await repo.markSearchFailed(msg.searchId);
    await redis.publish(CHANNELS.routeDone, JSON.stringify({ searchId: msg.searchId, status: 'failed' }));
  } finally {
    stop();
    const left = await redis.decr(PENDING_KEY);
    if (left < 0) await redis.set(PENDING_KEY, '0');
    pendingGauge.set(Math.max(0, left));
  }
}

async function startStandaloneWorker() {
  if (!isRedpandaEnabled() || !kafka) {
    console.log('KAFKA_BROKERS not set; worker runs in-process inside API server.');
    return;
  }
  await ensureTopics();
  const consumer = kafka.consumer({ groupId: 'route-workers' });
  await consumer.connect();
  await consumer.subscribe({ topic: TOPICS.routeRequests, fromBeginning: false });

  await consumer.run({
    partitionsConsumedConcurrently: 6,
    eachMessage: async ({ message }) => {
      if (!message.value) return;
      await handleRouteJob(JSON.parse(message.value.toString()) as RouteRequestMessage);
    },
  });

  Bun.serve({
    port: config.workerMetricsPort,
    fetch: async (req) =>
      new URL(req.url).pathname === '/metrics'
        ? new Response(await registry.metrics(), { headers: { 'content-type': registry.contentType } })
        : new Response('worker ok'),
  });
  console.log(`worker consuming ${TOPICS.routeRequests}; metrics on :${config.workerMetricsPort}`);
}

if (import.meta.main) {
  startStandaloneWorker().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
