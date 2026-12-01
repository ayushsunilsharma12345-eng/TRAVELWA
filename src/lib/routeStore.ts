import { createSignal } from 'solid-js';
import { tomorrowIso } from './format';
import type { RouteResult, Weights } from './types';

export const DEFAULT_WEIGHTS: Weights = {
  time: 0.4,
  cost: 0.35,
  co2: 0.15,
  transfers: 0.1,
};

const [origin, setOrigin] = createSignal('Solapur');
const [destination, setDestination] = createSignal('Delhi');
const [date, setDate] = createSignal(tomorrowIso());
const [weights, setWeights] = createSignal<Weights>(DEFAULT_WEIGHTS);
const [result, setResult] = createSignal<RouteResult | null>(null);
const [selectedId, setSelectedId] = createSignal<string | null>(null);
const [meta, setMeta] = createSignal<{ ms: number; cached: boolean; via: 'cache' | 'ws' | 'poll'; cacheKey: string } | null>(null);

export const routeStore = {
  origin,
  setOrigin,
  destination,
  setDestination,
  date,
  setDate,
  weights,
  setWeights,
  result,
  setResult,
  selectedId,
  setSelectedId,
  meta,
  setMeta,
};
