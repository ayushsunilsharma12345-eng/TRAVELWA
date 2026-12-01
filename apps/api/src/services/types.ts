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
  departMin: number;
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

export interface RouteResult {
  query: SearchQuery;
  weights: Weights;
  options: RouteOption[];
  allOptions: RouteOption[];
  highlights: {
    fastest?: string;
    cheapest?: string;
    greenest?: string;
  };
  stats: {
    optionsGenerated: number;
    legsEvaluated: number;
    legsBySource: { simulated: number; scraped: number };
    paretoCount: number;
  };
  cities: Record<string, { lat: number; lon: number; code: string }>;
}
