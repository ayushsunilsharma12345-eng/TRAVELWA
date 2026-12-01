import type { CityInfo } from './types';

export const CITIES: Record<string, CityInfo> = {
  Mumbai: {
    name: 'Mumbai',
    code: 'BOM',
    state: 'Maharashtra',
    lat: 19.076,
    lon: 72.8777,
    hasAirport: true,
    isHub: true,
  },
  Pune: {
    name: 'Pune',
    code: 'PNQ',
    state: 'Maharashtra',
    lat: 18.5204,
    lon: 73.8567,
    hasAirport: true,
    isHub: true,
  },
  Solapur: {
    name: 'Solapur',
    code: 'SSE',
    state: 'Maharashtra',
    lat: 17.6599,
    lon: 75.9064,
    hasAirport: false,
    isHub: false,
  },
  Hyderabad: {
    name: 'Hyderabad',
    code: 'HYD',
    state: 'Telangana',
    lat: 17.385,
    lon: 78.4867,
    hasAirport: true,
    isHub: true,
  },
  Bengaluru: {
    name: 'Bengaluru',
    code: 'BLR',
    state: 'Karnataka',
    lat: 12.9716,
    lon: 77.5946,
    hasAirport: true,
    isHub: true,
  },
  Chennai: {
    name: 'Chennai',
    code: 'MAA',
    state: 'Tamil Nadu',
    lat: 13.0827,
    lon: 80.2707,
    hasAirport: true,
    isHub: true,
  },
  Delhi: {
    name: 'Delhi',
    code: 'DEL',
    state: 'NCR',
    lat: 28.6139,
    lon: 77.209,
    hasAirport: true,
    isHub: true,
  },
  Jaipur: {
    name: 'Jaipur',
    code: 'JAI',
    state: 'Rajasthan',
    lat: 26.9124,
    lon: 75.7873,
    hasAirport: true,
    isHub: true,
  },
  Ahmedabad: {
    name: 'Ahmedabad',
    code: 'AMD',
    state: 'Gujarat',
    lat: 23.0225,
    lon: 72.5714,
    hasAirport: true,
    isHub: true,
  },
  Kolkata: {
    name: 'Kolkata',
    code: 'CCU',
    state: 'West Bengal',
    lat: 22.5726,
    lon: 88.3639,
    hasAirport: true,
    isHub: true,
  },
  Goa: {
    name: 'Goa',
    code: 'GOI',
    state: 'Goa',
    lat: 15.4909,
    lon: 73.8278,
    hasAirport: true,
    isHub: false,
  },
  Nagpur: {
    name: 'Nagpur',
    code: 'NAG',
    state: 'Maharashtra',
    lat: 21.1458,
    lon: 79.0882,
    hasAirport: true,
    isHub: true,
  },
};

export const CITY_NAMES = Object.keys(CITIES);

export function normalizeCity(input: string): string | null {
  const key = input.trim().toLowerCase();
  const match = CITY_NAMES.find((name) => name.toLowerCase() === key);
  return match ?? null;
}

export function haversineKm(fromName: string, toName: string): number {
  const a = CITIES[fromName];
  const b = CITIES[toName];
  if (!a || !b) return 0;
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.asin(Math.sqrt(h));
}
