import { CITIES, CITY_NAMES, haversineKm } from './cities.ts';
import { connectingOptions, directOptions, highlights, scoreAllOptions } from './optimizer.ts';
import type { Provider } from './providers.ts';
import type { Leg, RouteResult, SearchQuery, Weights } from './types.ts';

async function fetchLegs(from: string, to: string, date: string, providers: Provider[]): Promise<Leg[]> {
  const lists = await Promise.all(providers.map((p) => p.search({ from, to, date })));
  return lists.flat();
}

export async function computeRoutes(
  query: SearchQuery,
  providers: Provider[],
  weights: Weights,
): Promise<RouteResult> {
  const { origin, destination, date } = query;
  const directLegs = await fetchLegs(origin, destination, date, providers);

  let legsEvaluated = directLegs.length;
  let simulatedCount = directLegs.filter((l) => l.source === 'simulated').length;
  let scrapedCount = directLegs.filter((l) => l.source === 'scraped').length;

  const rawOptions = [...directOptions(directLegs)];

  const hubProviders = providers.filter((p) => !p.directOnly);
  const directKm = haversineKm(origin, destination);
  const candidateHubs = CITY_NAMES.filter((hub) => {
    if (hub === origin || hub === destination || !CITIES[hub].isHub) return false;
    const d1 = haversineKm(origin, hub);
    const d2 = haversineKm(hub, destination);
    return d1 + d2 <= Math.max(directKm * 1.48, directKm + 260);
  });

  const hubBatches = await Promise.all(
    candidateHubs.map(async (hub) => {
      const [first, second] = await Promise.all([
        fetchLegs(origin, hub, date, hubProviders),
        fetchLegs(hub, destination, date, hubProviders),
      ]);
      return { first, second };
    }),
  );

  for (const { first, second } of hubBatches) {
    legsEvaluated += first.length + second.length;
    simulatedCount +=
      first.filter((l) => l.source === 'simulated').length +
      second.filter((l) => l.source === 'simulated').length;
    scrapedCount +=
      first.filter((l) => l.source === 'scraped').length +
      second.filter((l) => l.source === 'scraped').length;
    rawOptions.push(...connectingOptions(first, second));
  }

  const allRanked = scoreAllOptions(rawOptions, weights);
  const topOptions = allRanked.slice(0, 10);

  const cityMap: Record<string, { lat: number; lon: number; code: string }> = {};
  for (const name of CITY_NAMES) {
    const c = CITIES[name];
    cityMap[name] = { lat: c.lat, lon: c.lon, code: c.code };
  }

  return {
    query,
    weights,
    options: topOptions,
    allOptions: allRanked,
    highlights: highlights(topOptions),
    stats: {
      optionsGenerated: allRanked.length,
      legsEvaluated,
      legsBySource: { simulated: simulatedCount, scraped: scrapedCount },
      paretoCount: allRanked.filter((o) => o.pareto).length,
    },
    cities: cityMap,
  };
}
