import { auth, type SessionUser } from './auth';
import type { RouteOption, RouteResult, SearchQuery, Weights } from './types';

export interface SearchApiResponse {
  searchId: string;
  status: 'done' | 'pending';
  cached: boolean;
  cacheKey: string;
  result?: RouteResult;
}

export interface TelemetryResponse {
  infrastructure: {
    runtime: string;
    frontend: string;
    database: string;
    cache: string;
    queue: string;
  };
  cache: {
    enabled: boolean;
    hits: number;
    misses: number;
    hitRate: number;
    avgCacheMs: number;
    avgComputeMs: number;
    keys: string[];
  };
  providers: Array<{
    name: string;
    mode: 'flight' | 'train' | 'bus' | 'taxi';
    source: 'simulated' | 'scraped';
    coverage: string;
    avgSpeedKmh: number;
    co2PerKmKg: number;
    directOnly: boolean;
  }>;
  recentSearches: Array<{
    id: string;
    origin: string;
    destination: string;
    date: string;
    status: string;
    computeMs: number | null;
    cacheKey: string;
  }>;
  prometheusPreview: string;
}

export interface SavedTripItem {
  id: string;
  origin: string;
  destination: string;
  date: string;
  optionId: string;
  payload: {
    option: RouteOption;
    cities: Record<string, { lat: number; lon: number; code: string }>;
  };
  createdAt: string;
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  const tok = auth.token();
  if (tok) {
    headers.set('Authorization', `Bearer ${tok}`);
  }
  const res = await fetch(path, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  async register(email: string, password: string) {
    return apiFetch<{ token: string; user: SessionUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },
  async login(email: string, password: string) {
    return apiFetch<{ token: string; user: SessionUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },
  async createSession() {
    return apiFetch<{ token: string; user: SessionUser }>('/api/auth/session', {
      method: 'POST',
    });
  },
  async githubAuthUrl() {
    return apiFetch<{ configured: boolean; callbackUrl: string; url: string | null }>('/api/auth/github/url');
  },
  async cities() {
    return apiFetch<{ cities: string[] }>('/api/routes/cities');
  },
  async search(body: SearchQuery & { weights?: Weights }) {
    return apiFetch<SearchApiResponse>('/api/routes/search', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  async result(searchId: string) {
    return apiFetch<{ searchId: string; status: 'done' | 'pending' | 'failed'; result?: RouteResult }>(
      `/api/routes/${searchId}`,
    );
  },
  wsUrl(searchId: string): string {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const tok = encodeURIComponent(auth.token() || '');
    return `${proto}//${window.location.host}/ws/routes/${searchId}?token=${tok}`;
  },
  async telemetry() {
    return apiFetch<TelemetryResponse>('/api/admin/telemetry');
  },
  async toggleCache(enabled: boolean) {
    return apiFetch<{ enabled: boolean }>('/api/admin/cache/toggle', {
      method: 'POST',
      body: JSON.stringify({ enabled }),
    });
  },
  async clearCache() {
    return apiFetch<{ cleared: boolean }>('/api/admin/cache/clear', {
      method: 'POST',
    });
  },
  async listSaved() {
    return apiFetch<{ trips: SavedTripItem[] }>('/api/saved');
  },
  async saveTrip(body: {
    origin: string;
    destination: string;
    date: string;
    optionId: string;
    payload: { option: RouteOption; cities: Record<string, { lat: number; lon: number; code: string }> };
  }) {
    return apiFetch<{ trip: SavedTripItem }>('/api/saved', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  async deleteSaved(id: string) {
    return apiFetch<{ ok: boolean }>(`/api/saved/${id}`, {
      method: 'DELETE',
    });
  },
};
