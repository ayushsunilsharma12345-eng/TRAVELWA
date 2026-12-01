import { CITIES, CITY_NAMES, haversineKm } from './cities';
import { connectingOptions, directOptions, highlights, scoreAllOptions } from './optimizer';
import type { Leg, ProviderSummary, RouteResult, SearchQuery, Weights } from './types';

export const PROVIDERS: ProviderSummary[] = [
  {
    name: 'SkyJet Air',
    mode: 'flight',
    source: 'simulated',
    coverage: 'All domestic airport hubs',
    avgSpeedKmh: 760,
    co2PerKmKg: 0.145,
    directOnly: false,
    status: 'operational',
  },
  {
    name: 'IndiAir Express',
    mode: 'flight',
    source: 'simulated',
    coverage: 'Tier-1 & Tier-2 trunk routes',
    avgSpeedKmh: 720,
    co2PerKmKg: 0.132,
    directOnly: false,
    status: 'operational',
  },
  {
    name: 'Vande Rail',
    mode: 'train',
    source: 'simulated',
    coverage: 'High-speed intercity rail corridors',
    avgSpeedKmh: 92,
    co2PerKmKg: 0.024,
    directOnly: false,
    status: 'operational',
  },
  {
    name: 'Deccan Express',
    mode: 'train',
    source: 'simulated',
    coverage: 'Overnight & regional rail network',
    avgSpeedKmh: 66,
    co2PerKmKg: 0.028,
    directOnly: false,
    status: 'operational',
  },
  {
    name: 'ScrapeBus',
    mode: 'bus',
    source: 'scraped',
    coverage: 'Live timetable fixture (highway coaches)',
    avgSpeedKmh: 58,
    co2PerKmKg: 0.042,
    directOnly: true,
    status: 'operational',
  },
  {
    name: 'InterCity Cab',
    mode: 'taxi',
    source: 'simulated',
    coverage: 'Point-to-point regional expressways (< 520 km)',
    avgSpeedKmh: 68,
    co2PerKmKg: 0.118,
    directOnly: true,
    status: 'operational',
  },
];

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededFloat(seed: number, offset: number): number {
  const x = Math.sin(seed + offset * 9301) * 10000;
  return x - Math.floor(x);
}

/** Generate deterministic legs for a direct city pair across applicable providers. */
export function queryLegsForPair(from: string, to: string, date: string): Leg[] {
  const fromCity = CITIES[from];
  const toCity = CITIES[to];
  if (!fromCity || !toCity || from === to) return [];

  const km = haversineKm(from, to);
  const seed = hashSeed(`${from}:${to}:${date}`);
  const legs: Leg[] = [];

  // 1. Flights (only if both cities have airports and distance >= 220 km)
  if (fromCity.hasAirport && toCity.hasAirport && km >= 220) {
    const flightTimes = [390, 645, 960, 1210]; // 06:30, 10:45, 16:00, 20:10
    flightTimes.forEach((baseDepart, idx) => {
      const provider = idx % 2 === 0 ? 'SkyJet Air' : 'IndiAir Express';
      const jitter = Math.round((seededFloat(seed, idx + 1) - 0.5) * 35);
      const departMin = (baseDepart + jitter + 1440) % 1440;
      const durationMin = Math.round((km / (provider === 'SkyJet Air' ? 760 : 720)) * 60 + 48);
      const priceFactor = provider === 'SkyJet Air' ? 3.8 : 3.35;
      const priceInr = Math.round((1950 + km * priceFactor + seededFloat(seed, idx + 11) * 750) / 10) * 10;
      const co2Kg = Math.round(km * (provider === 'SkyJet Air' ? 0.145 : 0.132) * 10) / 10;
      legs.push({
        provider,
        mode: 'flight',
        from,
        to,
        departMin,
        durationMin,
        priceInr,
        co2Kg,
        source: 'simulated',
      });
    });
  }

  // 2. Trains (Vande Rail for <= 1250 km, Deccan Express for all rail pairs)
  if (km <= 1250) {
    const departMin = 375 + Math.round(seededFloat(seed, 21) * 40);
    const roadRailKm = km * 1.18;
    const durationMin = Math.round((roadRailKm / 92) * 60 + 18);
    const priceInr = Math.round((340 + roadRailKm * 1.55) / 10) * 10;
    const co2Kg = Math.round(roadRailKm * 0.024 * 10) / 10;
    legs.push({
      provider: 'Vande Rail',
      mode: 'train',
      from,
      to,
      departMin,
      durationMin,
      priceInr,
      co2Kg,
      source: 'simulated',
    });
  }

  [480, 1095, 1340].forEach((baseDepart, idx) => {
    if (idx === 1 && km > 1450) return;
    const roadRailKm = km * 1.22;
    const departMin = (baseDepart + Math.round(seededFloat(seed, 30 + idx) * 30)) % 1440;
    const durationMin = Math.round((roadRailKm / 66) * 60 + 25);
    const priceInr = Math.round((190 + roadRailKm * 0.85) / 10) * 10;
    const co2Kg = Math.round(roadRailKm * 0.028 * 10) / 10;
    legs.push({
      provider: 'Deccan Express',
      mode: 'train',
      from,
      to,
      departMin,
      durationMin,
      priceInr,
      co2Kg,
      source: 'simulated',
    });
  });

  // 3. Scraped Bus timetable fixture (ScrapeBus, up to 1100 km)
  if (km <= 1100) {
    [420, 810, 1290].forEach((baseDepart, idx) => {
      const roadKm = km * 1.25;
      const departMin = (baseDepart + Math.round(seededFloat(seed, 40 + idx) * 25)) % 1440;
      const durationMin = Math.round((roadKm / 58) * 60 + 20);
      const priceInr = Math.round((160 + roadKm * 1.05 + seededFloat(seed, 50 + idx) * 120) / 10) * 10;
      const co2Kg = Math.round(roadKm * 0.042 * 10) / 10;
      legs.push({
        provider: 'ScrapeBus',
        mode: 'bus',
        from,
        to,
        departMin,
        durationMin,
        priceInr,
        co2Kg,
        source: 'scraped',
      });
    });
  }

  // 4. InterCity Cab (feasible for regional distances <= 520 km)
  if (km <= 520) {
    [360, 540, 840, 1080].forEach((departMin, idx) => {
      const roadKm = km * 1.22;
      const durationMin = Math.round((roadKm / 68) * 60);
      const priceInr = Math.round((450 + roadKm * 11.5 + idx * 40) / 10) * 10;
      const co2Kg = Math.round(roadKm * 0.118 * 10) / 10;
      legs.push({
        provider: 'InterCity Cab',
        mode: 'taxi',
        from,
        to,
        departMin,
        durationMin,
        priceInr,
        co2Kg,
        source: 'simulated',
      });
    });
  }

  return legs;
}

/**
 * Compute direct and 1-transfer multi-modal route options through intermediate hubs,
 * rank by user preference weights, and identify the Pareto frontier.
 */
export function computeRoutes(query: SearchQuery, weights: Weights): RouteResult {
  const { origin, destination, date } = query;
  const directLegs = queryLegsForPair(origin, destination, date);
  let legsEvaluated = directLegs.length;
  let simulatedCount = directLegs.filter((l) => l.source === 'simulated').length;
  let scrapedCount = directLegs.filter((l) => l.source === 'scraped').length;

  const rawOptions = [...directOptions(directLegs)];

  // Evaluate 1-transfer connections through reasonable hub cities (avoid excessive detours)
  const directKm = haversineKm(origin, destination);
  const candidateHubs = CITY_NAMES.filter((hub) => {
    if (hub === origin || hub === destination) return false;
    if (!CITIES[hub].isHub) return false;
    const d1 = haversineKm(origin, hub);
    const d2 = haversineKm(hub, destination);
    return d1 + d2 <= Math.max(directKm * 1.48, directKm + 260);
  });

  for (const hub of candidateHubs) {
    const first = queryLegsForPair(origin, hub, date);
    const second = queryLegsForPair(hub, destination, date);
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
      legsBySource: {
        simulated: simulatedCount,
        scraped: scrapedCount,
      },
      paretoCount: allRanked.filter((o) => o.pareto).length,
    },
    cities: cityMap,
  };
}
