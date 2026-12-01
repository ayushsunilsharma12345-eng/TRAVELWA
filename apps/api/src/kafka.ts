import { Kafka, logLevel } from 'kafkajs';
import { config, TOPICS } from './config.ts';
import type { SearchQuery, Weights } from './services/types.ts';

export interface RouteRequestMessage {
  searchId: string;
  query: SearchQuery;
  weights: Weights;
  cacheKey: string;
  enqueuedAt: number;
}

export const isRedpandaEnabled = () => config.kafkaBrokers.length > 0;

export const kafka = isRedpandaEnabled()
  ? new Kafka({ clientId: 'travel-intelligence', brokers: config.kafkaBrokers, logLevel: logLevel.WARN })
  : null;

export const producer = kafka ? kafka.producer() : null;
let producerReady: Promise<void> | null = null;

type LocalHandler = (msg: RouteRequestMessage) => Promise<void>;
let localWorkerHandler: LocalHandler | null = null;

export function registerLocalWorker(handler: LocalHandler) {
  localWorkerHandler = handler;
}

export async function ensureTopics(retries = 10, delayMs = 2000) {
  if (!kafka) return;
  for (let attempt = 1; ; attempt++) {
    const admin = kafka.admin();
    try {
      await admin.connect();
      await admin.createTopics({
        waitForLeaders: true,
        topics: [{ topic: TOPICS.routeRequests, numPartitions: 6, replicationFactor: 1 }],
      });
      await admin.disconnect();
      return;
    } catch (err) {
      await admin.disconnect().catch(() => {});
      if (attempt >= retries) throw err;
      console.warn(`Redpanda not ready (attempt ${attempt}/${retries}), retrying in ${delayMs}ms...`);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

export const connectProducer = async () => {
  if (!producer) return;
  return (producerReady ??= producer.connect());
};

export async function publishRouteRequest(msg: RouteRequestMessage) {
  if (producer) {
    await connectProducer();
    await producer.send({
      topic: TOPICS.routeRequests,
      messages: [{ key: msg.cacheKey, value: JSON.stringify(msg) }],
    });
    return;
  }

  // Asynchronous in-process dispatch when Redpanda broker is not configured
  if (localWorkerHandler) {
    const handler = localWorkerHandler;
    if (process.env.VERCEL === '1') {
      await handler(msg);
      return;
    }
    queueMicrotask(() => {
      handler(msg).catch((err) => console.error('local worker failed', err));
    });
  }
}
