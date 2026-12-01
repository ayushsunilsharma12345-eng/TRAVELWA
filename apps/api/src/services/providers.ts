import { CITIES, haversineKm } from './cities.ts';
import type { Leg, LegSource, TransportMode } from './types.ts';

export interface LegQuery {
  from: string;
  to: string;
  date: string;
}

export interface Provider {
  name: string;
  mode: TransportMode;
  source: LegSource;
  directOnly: boolean;
  coverage: string;
  avgSpeedKmh: number;
  co2PerKmKg: number;
  search(query: LegQuery): Promise<Leg[]>;
}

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

export function makeSimulatedProviders(): Provider[] {
  return [
    {
      name: 'SkyJet Air',
      mode: 'flight',
      source: 'simulated',
      directOnly: false,
      coverage: 'All domestic airport hubs',
      avgSpeedKmh: 760,
      co2PerKmKg: 0.145,
      async search({ from, to, date }) {
        const fc = CITIES[from];
        const tc = CITIES[to];
        const km = haversineKm(from, to);
        if (!fc?.hasAirport || !tc?.hasAirport || km < 220) return [];
        const seed = hashSeed(`sky:${from}:${to}:${date}`);
        return [390, 960].map((base, idx) => {
          const jitter = Math.round((seededFloat(seed, idx + 1) - 0.5) * 35);
          return {
            provider: 'SkyJet Air',
            mode: 'flight',
            from,
            to,
            departMin: (base + jitter + 1440) % 1440,
            durationMin: Math.round((km / 760) * 60 + 48),
            priceInr: Math.round((1950 + km * 3.8 + seededFloat(seed, idx + 10) * 750) / 10) * 10,
            co2Kg: Math.round(km * 0.145 * 10) / 10,
            source: 'simulated',
          };
        });
      },
    },
    {
      name: 'IndiAir Express',
      mode: 'flight',
      source: 'simulated',
      directOnly: false,
      coverage: 'Tier-1 & Tier-2 trunk routes',
      avgSpeedKmh: 720,
      co2PerKmKg: 0.132,
      async search({ from, to, date }) {
        const fc = CITIES[from];
        const tc = CITIES[to];
        const km = haversineKm(from, to);
        if (!fc?.hasAirport || !tc?.hasAirport || km < 220) return [];
        const seed = hashSeed(`indi:${from}:${to}:${date}`);
        return [645, 1210].map((base, idx) => {
          const jitter = Math.round((seededFloat(seed, idx + 3) - 0.5) * 35);
          return {
            provider: 'IndiAir Express',
            mode: 'flight',
            from,
            to,
            departMin: (base + jitter + 1440) % 1440,
            durationMin: Math.round((km / 720) * 60 + 48),
            priceInr: Math.round((1850 + km * 3.35 + seededFloat(seed, idx + 15) * 650) / 10) * 10,
            co2Kg: Math.round(km * 0.132 * 10) / 10,
            source: 'simulated',
          };
        });
      },
    },
    {
      name: 'Vande Rail',
      mode: 'train',
      source: 'simulated',
      directOnly: false,
      coverage: 'High-speed intercity rail corridors',
      avgSpeedKmh: 92,
      co2PerKmKg: 0.024,
      async search({ from, to, date }) {
        const km = haversineKm(from, to);
        if (km > 1250 || from === to) return [];
        const seed = hashSeed(`vande:${from}:${to}:${date}`);
        const railKm = km * 1.18;
        return [
          {
            provider: 'Vande Rail',
            mode: 'train',
            from,
            to,
            departMin: 375 + Math.round(seededFloat(seed, 21) * 40),
            durationMin: Math.round((railKm / 92) * 60 + 18),
            priceInr: Math.round((340 + railKm * 1.55) / 10) * 10,
            co2Kg: Math.round(railKm * 0.024 * 10) / 10,
            source: 'simulated',
          },
        ];
      },
    },
    {
      name: 'Deccan Express',
      mode: 'train',
      source: 'simulated',
      directOnly: false,
      coverage: 'Overnight & regional rail network',
      avgSpeedKmh: 66,
      co2PerKmKg: 0.028,
      async search({ from, to, date }) {
        const km = haversineKm(from, to);
        if (from === to) return [];
        const seed = hashSeed(`deccan:${from}:${to}:${date}`);
        const railKm = km * 1.22;
        return [480, 1095, 1340]
          .filter((_, idx) => !(idx === 1 && km > 1450))
          .map((base, idx) => ({
            provider: 'Deccan Express',
            mode: 'train' as const,
            from,
            to,
            departMin: (base + Math.round(seededFloat(seed, 30 + idx) * 30)) % 1440,
            durationMin: Math.round((railKm / 66) * 60 + 25),
            priceInr: Math.round((190 + railKm * 0.85) / 10) * 10,
            co2Kg: Math.round(railKm * 0.028 * 10) / 10,
            source: 'simulated' as const,
          }));
      },
    },
    {
      name: 'InterCity Cab',
      mode: 'taxi',
      source: 'simulated',
      directOnly: true,
      coverage: 'Point-to-point regional expressways (< 520 km)',
      avgSpeedKmh: 68,
      co2PerKmKg: 0.118,
      async search({ from, to }) {
        const km = haversineKm(from, to);
        if (km > 520 || from === to) return [];
        const roadKm = km * 1.22;
        return [360, 540, 840, 1080].map((departMin, idx) => ({
          provider: 'InterCity Cab',
          mode: 'taxi',
          from,
          to,
          departMin,
          durationMin: Math.round((roadKm / 68) * 60),
          priceInr: Math.round((450 + roadKm * 11.5 + idx * 40) / 10) * 10,
          co2Kg: Math.round(roadKm * 0.118 * 10) / 10,
          source: 'simulated',
        }));
      },
    },
  ];
}
