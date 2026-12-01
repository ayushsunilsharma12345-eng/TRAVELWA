import type { Leg, RouteHighlights, RouteOption, Weights } from './types';

export const DEFAULT_WEIGHTS: Weights = {
  time: 0.4,
  cost: 0.35,
  co2: 0.15,
  transfers: 0.1,
};

export const MIN_LAYOVER_MIN = 45;
export const MAX_WAIT_MIN = 600;

export type RawOption = Omit<RouteOption, 'score' | 'pareto'>;

const sig = (legs: Leg[]) =>
  legs.map((l) => `${l.provider}:${l.from}>${l.to}@${l.departMin}`).join('|');

export function directOptions(legs: Leg[]): RawOption[] {
  return legs.map((l) => ({
    id: sig([l]),
    legs: [l],
    totalMin: l.durationMin,
    totalPriceInr: l.priceInr,
    totalCo2Kg: l.co2Kg,
    transfers: 0,
  }));
}

/** Combine first/second legs through a hub, enforcing a minimum layover and a maximum wait. */
export function connectingOptions(first: Leg[], second: Leg[]): RawOption[] {
  const out: RawOption[] = [];
  for (const a of first) {
    const arrival = a.departMin + a.durationMin;
    for (const b of second) {
      let wait = (((b.departMin - arrival) % 1440) + 1440) % 1440;
      if (wait < MIN_LAYOVER_MIN) wait += 1440;
      if (wait > MAX_WAIT_MIN) continue;
      out.push({
        id: sig([a, b]),
        legs: [a, b],
        totalMin: a.durationMin + wait + b.durationMin,
        totalPriceInr: a.priceInr + b.priceInr,
        totalCo2Kg: Math.round((a.co2Kg + b.co2Kg) * 10) / 10,
        transfers: 1,
      });
    }
  }
  return out;
}

/** a dominates b when a is no worse on every objective and strictly better on at least one. */
export function dominates(a: RawOption, b: RawOption): boolean {
  const le =
    a.totalMin <= b.totalMin &&
    a.totalPriceInr <= b.totalPriceInr &&
    a.totalCo2Kg <= b.totalCo2Kg;
  const lt =
    a.totalMin < b.totalMin ||
    a.totalPriceInr < b.totalPriceInr ||
    a.totalCo2Kg < b.totalCo2Kg;
  return le && lt;
}

export function paretoSet(options: RawOption[]): Set<string> {
  // Sort by time, price, then CO2 so any dominating option always precedes dominated ones.
  const sorted = [...options].sort(
    (x, y) =>
      x.totalMin - y.totalMin ||
      x.totalPriceInr - y.totalPriceInr ||
      x.totalCo2Kg - y.totalCo2Kg,
  );
  const front: RawOption[] = [];
  for (const o of sorted) {
    if (!front.some((f) => dominates(f, o))) front.push(o);
  }
  return new Set(front.map((f) => f.id));
}

const norm = (v: number, min: number, max: number) =>
  max === min ? 0 : (v - min) / (max - min);

export function scoreAllOptions(
  options: RawOption[],
  weights: Weights = DEFAULT_WEIGHTS,
): RouteOption[] {
  if (options.length === 0) return [];
  const seen = new Set<string>();
  const unique = options.filter((o) => (seen.has(o.id) ? false : (seen.add(o.id), true)));

  const range = (f: (o: RawOption) => number) => {
    const vals = unique.map(f);
    return [Math.min(...vals), Math.max(...vals)] as const;
  };
  const [tMin, tMax] = range((o) => o.totalMin);
  const [pMin, pMax] = range((o) => o.totalPriceInr);
  const [cMin, cMax] = range((o) => o.totalCo2Kg);

  const sum = weights.time + weights.cost + weights.co2 + weights.transfers || 1;
  const pareto = paretoSet(unique);

  return unique
    .map((o): RouteOption => {
      const penalty =
        (weights.time * norm(o.totalMin, tMin, tMax) +
          weights.cost * norm(o.totalPriceInr, pMin, pMax) +
          weights.co2 * norm(o.totalCo2Kg, cMin, cMax) +
          weights.transfers * o.transfers) /
        sum;
      return {
        ...o,
        score: Math.round((1 - Math.min(1, penalty)) * 1000) / 10,
        pareto: pareto.has(o.id),
      };
    })
    .sort((a, b) => b.score - a.score);
}

export function rankOptions(
  options: RawOption[],
  weights: Weights = DEFAULT_WEIGHTS,
  topN = 10,
): RouteOption[] {
  return scoreAllOptions(options, weights).slice(0, topN);
}

export function highlights(options: RouteOption[]): RouteHighlights {
  if (options.length === 0) return {};
  const by = (f: (o: RouteOption) => number) =>
    options.reduce((best, o) => (f(o) < f(best) ? o : best)).id;
  return {
    fastest: by((o) => o.totalMin),
    cheapest: by((o) => o.totalPriceInr),
    greenest: by((o) => o.totalCo2Kg),
  };
}
