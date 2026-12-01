export type TransportMode = 'flight' | 'train' | 'bus' | 'taxi';

export type LegSource = 'simulated' | 'scraped';

export interface CityInfo {
  name: string;
  code: string;
  state: string;
  lat: number;
  lon: number;
  hasAirport: boolean;
  isHub: boolean;
}

export interface Leg {
  provider: string;
  mode: TransportMode;
  from: string;
  to: string;
  departMin: number; // minutes from 00:00
  durationMin: number;
  priceInr: number;
  co2Kg: number;
  source: LegSource;
}

export interface Weights {
  time: number;
  cost: number;
  co2: number;
  transfers: number;
}

export interface SearchQuery {
  origin: string;
  destination: string;
  date: string;
}

export interface RouteOption {
  id: string;
  legs: Leg[];
  totalMin: number;
  totalPriceInr: number;
  totalCo2Kg: number;
  transfers: number;
  score: number;
  pareto: boolean;
}

export interface RouteHighlights {
  fastest?: string;
  cheapest?: string;
  greenest?: string;
}

export interface RouteStats {
  optionsGenerated: number;
  legsEvaluated: number;
  legsBySource: {
    simulated: number;
    scraped: number;
  };
  paretoCount: number;
}

export interface RouteResult {
  query: SearchQuery;
  weights: Weights;
  options: RouteOption[];
  allOptions: RouteOption[];
  highlights: RouteHighlights;
  stats: RouteStats;
  cities: Record<string, { lat: number; lon: number; code: string }>;
}

export interface SearchResponse {
  searchId: string;
  status: 'done';
  cached: boolean;
  computeMs: number;
  cacheKey: string;
  result: RouteResult;
}

export interface ProviderSummary {
  name: string;
  mode: TransportMode;
  source: LegSource;
  coverage: string;
  avgSpeedKmh: number;
  co2PerKmKg: number;
  directOnly: boolean;
  status: 'operational';
}

export interface CacheStats {
  enabled: boolean;
  entries: number;
  hits: number;
  misses: number;
  hitRate: number;
  avgCacheMs: number;
  avgComputeMs: number;
}

export interface SavedTrip {
  id: string;
  savedAt: string;
  query: SearchQuery;
  option: RouteOption;
  cities: Record<string, { lat: number; lon: number; code: string }>;
}
