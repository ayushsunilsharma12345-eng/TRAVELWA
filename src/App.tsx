import { ArrowLeftRight } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import OptionCard from './components/OptionCard';
import ParetoChart from './components/ParetoChart';
import ProvidersCacheView from './components/ProvidersCacheView';
import RouteMap3D from './components/RouteMap3D';
import SavedTripsView from './components/SavedTripsView';
import { clearRouteCache, executeRouteSearch, getCacheStats, getCachedEntries, setCacheEnabled } from './lib/cache';
import { CITY_NAMES, haversineKm } from './lib/cities';
import { formatCo2, formatDuration, formatInr, tomorrowIso } from './lib/format';
import { DEFAULT_WEIGHTS } from './lib/optimizer';
import type { SavedTrip, SearchResponse, TransportMode, Weights } from './lib/types';

type ActiveTab = 'planner' | 'pareto' | 'providers' | 'saved';
type ModeFilter = 'all' | TransportMode;

const SAVED_STORAGE_KEY = 'wayline_saved_trips_v1';

const WEIGHT_PRESETS: Array<{ label: string; weights: Weights }> = [
  { label: 'Balanced', weights: DEFAULT_WEIGHTS },
  { label: 'Fastest', weights: { time: 0.75, cost: 0.1, co2: 0.05, transfers: 0.1 } },
  { label: 'Lowest Fare', weights: { time: 0.15, cost: 0.7, co2: 0.05, transfers: 0.1 } },
  { label: 'Lowest CO₂', weights: { time: 0.15, cost: 0.15, co2: 0.6, transfers: 0.1 } },
];

function loadSavedTrips(): SavedTrip[] {
  try {
    const raw = localStorage.getItem(SAVED_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SavedTrip[]) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('planner');
  const [origin, setOrigin] = useState('Solapur');
  const [destination, setDestination] = useState('Delhi');
  const [date, setDate] = useState(tomorrowIso);
  const [weights, setWeights] = useState<Weights>(DEFAULT_WEIGHTS);
  const [modeFilter, setModeFilter] = useState<ModeFilter>('all');

  const [response, setResponse] = useState<SearchResponse>(() =>
    executeRouteSearch({ origin: 'Solapur', destination: 'Delhi', date: tomorrowIso() }, DEFAULT_WEIGHTS),
  );
  const [selectedId, setSelectedId] = useState<string | null>(() => response.result.options[0]?.id ?? null);
  const [error, setError] = useState('');
  const [cacheRevision, setCacheRevision] = useState(0);
  const [savedTrips, setSavedTrips] = useState<SavedTrip[]>(loadSavedTrips);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(savedTrips));
    } catch {
      // ignore quota failures
    }
  }, [savedTrips]);

  const runSearch = useCallback(
    (nextOrigin: string, nextDest: string, nextDate: string, nextWeights: Weights) => {
      if (nextOrigin === nextDest) {
        setError('Origin and destination must differ.');
        return;
      }
      setError('');
      const res = executeRouteSearch(
        { origin: nextOrigin, destination: nextDest, date: nextDate },
        nextWeights,
      );
      setResponse(res);
      setSelectedId(res.result.options[0]?.id ?? null);
      setCacheRevision((r) => r + 1);
    },
    [],
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    runSearch(origin, destination, date, weights);
  };

  const handleSwapCities = () => {
    const nextOrigin = destination;
    const nextDest = origin;
    setOrigin(nextOrigin);
    setDestination(nextDest);
    runSearch(nextOrigin, nextDest, date, weights);
  };

  const handleApplyPreset = (presetWeights: Weights) => {
    setWeights(presetWeights);
    runSearch(origin, destination, date, presetWeights);
  };

  const filteredOptions = useMemo(() => {
    const opts = response.result.options;
    if (modeFilter === 'all') return opts;
    return opts.filter((o) => o.legs.some((l) => l.mode === modeFilter));
  }, [response, modeFilter]);

  const selectedOption = useMemo(() => {
    return (
      filteredOptions.find((o) => o.id === selectedId) ??
      response.result.options.find((o) => o.id === selectedId) ??
      filteredOptions[0] ??
      response.result.options[0] ??
      null
    );
  }, [filteredOptions, response, selectedId]);

  const badgesFor = (id: string) => {
    const h = response.result.highlights;
    const opt = response.result.options.find((x) => x.id === id);
    return [
      h.fastest === id ? 'Fastest' : '',
      h.cheapest === id ? 'Cheapest' : '',
      h.greenest === id ? 'Greenest' : '',
      opt?.pareto ? 'Pareto-optimal' : '',
    ].filter(Boolean);
  };

  const isSaved = (optionId: string) => savedTrips.some((t) => t.option.id === optionId && t.query.date === response.result.query.date);

  const toggleSaveOption = (optionId: string) => {
    const opt = response.result.allOptions.find((o) => o.id === optionId);
    if (!opt) return;
    if (isSaved(optionId)) {
      setSavedTrips((prev) =>
        prev.filter((t) => !(t.option.id === optionId && t.query.date === response.result.query.date)),
      );
    } else {
      const trip: SavedTrip = {
        id: `${optionId}-${Date.now()}`,
        savedAt: new Date().toISOString(),
        query: response.result.query,
        option: opt,
        cities: response.result.cities,
      };
      setSavedTrips((prev) => [trip, ...prev]);
    }
  };

  const cacheStats = useMemo(() => {
    void cacheRevision;
    return getCacheStats();
  }, [cacheRevision]);

  const cachedEntries = useMemo(() => {
    void cacheRevision;
    return getCachedEntries();
  }, [cacheRevision]);

  const corridorKm = Math.round(haversineKm(response.result.query.origin, response.result.query.destination));

  return (
    <div className="min-h-screen bg-[#0b1120] text-slate-100">
      {/* 3-Zone Top Bar Contract */}
      <header className="border-b border-slate-800/90 bg-[#0b1120]">
        <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-8 px-6 py-4">
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('planner')}
            className="font-display text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            Wayline
          </button>

          {/* Zone 2: Clean single-line text nav links */}
          <nav className="flex items-center gap-6 overflow-x-auto text-sm font-medium">
            {(
              [
                ['planner', 'Route Planner'],
                ['pareto', 'Pareto Matrix'],
                ['providers', 'Providers & Cache'],
                ['saved', `Saved Trips${savedTrips.length > 0 ? ` (${savedTrips.length})` : ''}`],
              ] as const
            ).map(([tab, label]) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400 ${
                  activeTab === tab
                    ? 'border-sky-400 text-slate-50'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single primary action button */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveTab('planner');
                runSearch(origin, destination, date, weights);
              }}
              className="rounded-md bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-400 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-300"
            >
              Compare Routes
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1360px] px-6 py-7">
        {/* Compact Editorial Intro + Route Search Form (shared across Planner & Pareto Matrix) */}
        {(activeTab === 'planner' || activeTab === 'pareto') && (
          <section className="mb-7 space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="max-w-2xl text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl [text-wrap:balance]">
                  Find the best way to travel
                </h1>
                <p className="mt-1 max-w-2xl text-sm text-slate-400">
                  Compare flights, trains, buses, and cabs side by side, ranked by speed, fare, emissions, and transfers.
                </p>
              </div>
              <div className="font-mono text-xs text-slate-400 tabular-nums">
                {response.result.query.origin} → {response.result.query.destination} · {corridorKm.toLocaleString('en-IN')} km great-circle
              </div>
            </div>

            <form
              onSubmit={handleSubmit}
              className="rounded-lg border border-slate-800 bg-[#111827] p-4"
            >
              <div className="grid gap-3 md:grid-cols-[1fr_auto_1fr_180px_auto] md:items-end">
                <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-400">
                  <span>From</span>
                  <select
                    value={origin}
                    onChange={(e) => setOrigin(e.target.value)}
                    className="h-10 rounded-md border border-slate-700 bg-[#0b1120] px-3 text-sm text-slate-100 outline-none focus:border-sky-500"
                  >
                    {CITY_NAMES.map((city) => (
                      <option key={city} value={city}>
                        {city}
                      </option>
                    ))}
                  </select>
                </label>

                <button
                  type="button"
                  onClick={handleSwapCities}
                  title="Swap origin and destination"
                  aria-label="Swap origin and destination"
                  className="flex h-10 w-10 items-center justify-center rounded-md border border-slate-700 bg-[#0b1120] text-slate-400 transition-colors hover:border-slate-600 hover:text-slate-100 focus-visible:outline-2 focus-visible:outline-sky-400"
                >
                  <ArrowLeftRight className="h-4 w-4" />
                </button>

                <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-400">
                  <span>To</span>
                  <select
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    className="h-10 rounded-md border border-slate-700 bg-[#0b1120] px-3 text-sm text-slate-100 outline-none focus:border-sky-500"
                  >
                    {CITY_NAMES.map((city) => (
                      <option key={city} value={city}>
                        {city}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-400">
                  <span>Date</span>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="h-10 rounded-md border border-slate-700 bg-[#0b1120] px-3 font-mono text-sm text-slate-100 outline-none focus:border-sky-500"
                  />
                </label>

                <button
                  type="submit"
                  className="h-10 rounded-md bg-sky-500 px-5 text-sm font-semibold text-slate-950 transition-colors hover:bg-sky-400 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-300"
                >
                  Search Routes
                </button>
              </div>

              {/* Objective Weight Sliders + Quick Presets */}
              <div className="mt-4 border-t border-slate-800 pt-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-medium text-slate-400">
                    Optimization Priority Weights
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {WEIGHT_PRESETS.map((p) => {
                      const active =
                        Math.abs(weights.time - p.weights.time) < 0.01 &&
                        Math.abs(weights.cost - p.weights.cost) < 0.01 &&
                        Math.abs(weights.co2 - p.weights.co2) < 0.01;
                      return (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() => handleApplyPreset(p.weights)}
                          className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-sky-500/20 text-sky-300'
                              : 'bg-slate-800/70 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                  {(
                    [
                      ['time', 'Speed'],
                      ['cost', 'Price'],
                      ['co2', 'Low CO₂'],
                      ['transfers', 'Fewer transfers'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="flex flex-col gap-1.5 text-xs text-slate-400">
                      <div className="flex items-center justify-between">
                        <span>{label}</span>
                        <span className="font-mono text-slate-200 tabular-nums">
                          {Math.round(weights[key] * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(weights[key] * 100)}
                        onChange={(e) => {
                          const next = { ...weights, [key]: Number(e.target.value) / 100 };
                          setWeights(next);
                          runSearch(origin, destination, date, next);
                        }}
                        className="wayline-slider w-full"
                      />
                    </label>
                  ))}
                </div>
              </div>
            </form>

            {error && (
              <p className="text-sm text-red-400" role="alert">
                {error}
              </p>
            )}
          </section>
        )}

        {/* TAB 1: ROUTE PLANNER (Ranked List + Interactive 3D Map) */}
        {activeTab === 'planner' && (
          <div className="space-y-4">
            {/* Result Meta & Mode Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-sm text-slate-400" data-testid="result-meta">
                {response.result.options.length} best of{' '}
                <span className="font-mono text-slate-200 tabular-nums">
                  {response.result.stats.optionsGenerated}
                </span>{' '}
                options from{' '}
                <span className="font-mono text-slate-200 tabular-nums">
                  {response.result.stats.legsEvaluated}
                </span>{' '}
                legs · answered in{' '}
                <strong className="font-mono text-slate-100 tabular-nums">
                  {response.computeMs.toFixed(1)} ms
                </strong>{' '}
                ({response.cached ? 'cache hit' : 'computed'}) ·{' '}
                <span className="font-mono tabular-nums">
                  {response.result.stats.legsBySource.simulated}
                </span>{' '}
                simulated /{' '}
                <span className="font-mono tabular-nums">
                  {response.result.stats.legsBySource.scraped}
                </span>{' '}
                scraped legs
              </p>

              <div className="flex items-center gap-1 rounded-md border border-slate-800 bg-[#111827] p-1 text-xs">
                {(
                  [
                    ['all', 'All Modes'],
                    ['flight', 'Flight'],
                    ['train', 'Rail'],
                    ['bus', 'Coach'],
                    ['taxi', 'Cab'],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setModeFilter(m)}
                    className={`rounded px-2.5 py-1 font-medium transition-colors whitespace-nowrap shrink-0 ${
                      modeFilter === m
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* 2-Column Split: Ranked Cards + Sticky 3D Map */}
            <div className="grid gap-6 lg:grid-cols-12">
              <section className="space-y-3 lg:col-span-6">
                {filteredOptions.length === 0 ? (
                  <div className="rounded-lg border border-slate-800 bg-[#111827] p-8 text-center">
                    <p className="text-sm text-slate-300">
                      No top-ranked itineraries include this transport mode for {origin} → {destination}.
                    </p>
                    <button
                      type="button"
                      onClick={() => setModeFilter('all')}
                      className="mt-3 rounded-md border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-600"
                    >
                      Show All Modes
                    </button>
                  </div>
                ) : (
                  filteredOptions.map((opt, idx) => (
                    <OptionCard
                      key={opt.id}
                      option={opt}
                      index={idx}
                      badges={badgesFor(opt.id)}
                      selected={selectedOption?.id === opt.id}
                      saved={isSaved(opt.id)}
                      onSelect={() => setSelectedId(opt.id)}
                      onToggleSave={() => toggleSaveOption(opt.id)}
                    />
                  ))
                )}
              </section>

              <section className="lg:sticky lg:top-6 lg:col-span-6 lg:self-start">
                {selectedOption && (
                  <div className="space-y-3">
                    <RouteMap3D option={selectedOption} cities={response.result.cities} />

                    {/* Selected Route Telemetry Strip */}
                    <div className="grid grid-cols-3 gap-4 rounded-lg border border-slate-800 bg-[#111827] px-4 py-3 text-xs">
                      <div>
                        <div className="text-slate-500">Total Duration</div>
                        <div className="mt-0.5 font-mono text-sm font-semibold text-slate-100 tabular-nums">
                          {formatDuration(selectedOption.totalMin)}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">Total Fare</div>
                        <div className="mt-0.5 font-mono text-sm font-semibold text-slate-100 tabular-nums">
                          {formatInr(selectedOption.totalPriceInr)}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">Carbon Footprint</div>
                        <div className="mt-0.5 font-mono text-sm font-semibold text-emerald-400 tabular-nums">
                          {formatCo2(selectedOption.totalCo2Kg)}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </section>
            </div>
          </div>
        )}

        {/* TAB 2: PARETO FRONTIER MATRIX */}
        {activeTab === 'pareto' && (
          <ParetoChart
            options={response.result.allOptions.slice(0, 40)}
            selectedId={selectedOption?.id ?? null}
            onSelect={(id) => {
              setSelectedId(id);
              setActiveTab('planner');
            }}
          />
        )}

        {/* TAB 3: PROVIDERS & CACHE */}
        {activeTab === 'providers' && (
          <ProvidersCacheView
            cacheStats={cacheStats}
            cachedEntries={cachedEntries}
            onToggleCache={(enabled) => {
              setCacheEnabled(enabled);
              setCacheRevision((r) => r + 1);
            }}
            onClearCache={() => {
              clearRouteCache();
              setCacheRevision((r) => r + 1);
            }}
          />
        )}

        {/* TAB 4: SAVED TRIPS */}
        {activeTab === 'saved' && (
          <SavedTripsView
            trips={savedTrips}
            onLoadTrip={(trip) => {
              setOrigin(trip.query.origin);
              setDestination(trip.query.destination);
              setDate(trip.query.date);
              runSearch(trip.query.origin, trip.query.destination, trip.query.date, weights);
              setSelectedId(trip.option.id);
              setActiveTab('planner');
            }}
            onRemoveTrip={(id) => {
              setSavedTrips((prev) => prev.filter((t) => t.id !== id));
            }}
            onGoToPlanner={() => setActiveTab('planner')}
          />
        )}
      </main>
    </div>
  );
}
