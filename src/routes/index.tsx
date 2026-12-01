import { createEffect, createMemo, createSignal, For, onCleanup, onMount, Show } from 'solid-js';
import OptionCard from '../components/OptionCard';
import RouteMap3D from '../components/RouteMap3D';
import { api } from '../lib/api';
import { auth } from '../lib/auth';
import { MODE_LABEL, formatCo2, formatDuration, formatInr } from '../lib/format';
import { DEFAULT_WEIGHTS, routeStore } from '../lib/routeStore';
import type { RouteOption, RouteResult, TransportMode, Weights } from '../lib/types';

const FALLBACK_CITIES = [
  'Solapur',
  'Pune',
  'Mumbai',
  'Hyderabad',
  'Bengaluru',
  'Delhi',
  'Chennai',
  'Kolkata',
  'Ahmedabad',
  'Goa',
];

const PRESETS: Array<{ label: string; weights: Weights }> = [
  { label: 'Balanced', weights: DEFAULT_WEIGHTS },
  { label: 'Fastest', weights: { time: 0.75, cost: 0.12, co2: 0.05, transfers: 0.08 } },
  { label: 'Lowest Fare', weights: { time: 0.12, cost: 0.75, co2: 0.05, transfers: 0.08 } },
  { label: 'Low CO2', weights: { time: 0.15, cost: 0.15, co2: 0.62, transfers: 0.08 } },
];

export default function RoutePlannerPage() {
  const [cities, setCities] = createSignal<string[]>(FALLBACK_CITIES);
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [modeFilter, setModeFilter] = createSignal<'all' | TransportMode>('all');
  const [paretoOnly, setParetoOnly] = createSignal(false);
  const [savedByOptId, setSavedByOptId] = createSignal<Record<string, string>>({});

  let activeWs: WebSocket | null = null;
  let activeSearchToken = 0;

  const closeActiveWs = () => {
    if (activeWs) {
      activeWs.close();
      activeWs = null;
    }
  };

  async function ensureSession() {
    if (!auth.isAuthenticated()) {
      const sess = await api.createSession();
      auth.setSession(sess.token, sess.user);
    }
  }

  async function syncSavedTrips() {
    if (!auth.isAuthenticated()) return;
    try {
      const { trips } = await api.listSaved();
      const map: Record<string, string> = {};
      for (const t of trips) {
        map[t.optionId] = t.id;
      }
      setSavedByOptId(map);
    } catch {
      // Non-fatal if session is refreshing
    }
  }

  function waitForResult(searchId: string, token: number): Promise<{ result: RouteResult; via: 'ws' | 'poll' }> {
    return new Promise((resolve, reject) => {
      let settled = false;
      let pollTimer: number | undefined;
      let deadlineTimer: number | undefined;

      const finish = (val: { result: RouteResult; via: 'ws' | 'poll' }) => {
        if (settled) return;
        settled = true;
        window.clearInterval(pollTimer);
        window.clearTimeout(deadlineTimer);
        closeActiveWs();
        resolve(val);
      };

      const fail = (err: Error) => {
        if (settled) return;
        settled = true;
        window.clearInterval(pollTimer);
        window.clearTimeout(deadlineTimer);
        closeActiveWs();
        reject(err);
      };

      try {
        const ws = new WebSocket(api.wsUrl(searchId));
        activeWs = ws;
        ws.onmessage = (ev) => {
          if (token !== activeSearchToken) return;
          try {
            const msg = JSON.parse(String(ev.data)) as {
              status?: 'done' | 'failed';
              result?: RouteResult;
              error?: string;
            };
            if (msg.status === 'done' && msg.result) {
              finish({ result: msg.result, via: 'ws' });
            } else if (msg.status === 'failed') {
              fail(new Error('Route computation failed on worker'));
            } else if (msg.error) {
              fail(new Error(msg.error));
            }
          } catch {
            // Ignore malformed frame
          }
        };
      } catch {
        // Polling fallback handles completion cleanly
      }

      const pollOnce = async () => {
        if (settled || token !== activeSearchToken) return;
        try {
          const res = await api.result(searchId);
          if (res.status === 'done' && res.result) {
            finish({ result: res.result, via: 'poll' });
          } else if (res.status === 'failed') {
            fail(new Error('Route computation failed'));
          }
        } catch (err) {
          if (settled) return;
          fail(err instanceof Error ? err : new Error('Failed to fetch search result'));
        }
      };

      pollTimer = window.setInterval(pollOnce, 280);
      deadlineTimer = window.setTimeout(() => {
        fail(new Error('Route search timed out'));
      }, 15_000);
    });
  }

  async function runSearch(customWeights?: Weights) {
    const o = routeStore.origin();
    const d = routeStore.destination();
    const dt = routeStore.date();
    if (o === d) {
      setError('Origin and destination must be different cities.');
      return;
    }

    const token = ++activeSearchToken;
    closeActiveWs();
    setLoading(true);
    setError(null);

    try {
      await ensureSession();
      const t0 = performance.now();
      const w = customWeights ?? routeStore.weights();
      const res = await api.search({ origin: o, destination: d, date: dt, weights: w });
      if (token !== activeSearchToken) return;

      let finalResult: RouteResult;
      let via: 'cache' | 'ws' | 'poll';

      if (res.status === 'done' && res.result) {
        finalResult = res.result;
        via = 'cache';
      } else {
        const awaited = await waitForResult(res.searchId, token);
        if (token !== activeSearchToken) return;
        finalResult = awaited.result;
        via = awaited.via;
      }

      const elapsed = Math.max(0.2, Math.round((performance.now() - t0) * 10) / 10);
      routeStore.setResult(finalResult);
      routeStore.setMeta({ ms: elapsed, cached: res.cached, via, cacheKey: res.cacheKey });

      const currentSelected = routeStore.selectedId();
      if (!currentSelected || !finalResult.options.some((opt) => opt.id === currentSelected)) {
        routeStore.setSelectedId(finalResult.options[0]?.id ?? null);
      }
      await syncSavedTrips();
    } catch (err) {
      if (token !== activeSearchToken) return;
      setError(err instanceof Error ? err.message : 'Unable to compute routes');
    } finally {
      if (token === activeSearchToken) {
        setLoading(false);
      }
    }
  }

  onMount(async () => {
    try {
      await ensureSession();
      const [{ cities: list }] = await Promise.all([api.cities(), syncSavedTrips()]);
      if (list.length > 0) setCities(list);
    } catch {
      // Keep fallback city list
    }
    if (!routeStore.result()) {
      await runSearch();
    }
  });

  onCleanup(() => {
    activeSearchToken++;
    closeActiveWs();
  });

  const filteredOptions = createMemo<RouteOption[]>(() => {
    const res = routeStore.result();
    if (!res) return [];
    const mf = modeFilter();
    const po = paretoOnly();
    return res.options.filter((opt) => {
      if (po && !opt.pareto) return false;
      if (mf !== 'all' && !opt.legs.some((l) => l.mode === mf)) return false;
      return true;
    });
  });

  const selectedOption = createMemo<RouteOption | null>(() => {
    const res = routeStore.result();
    if (!res) return null;
    const id = routeStore.selectedId();
    return res.options.find((o) => o.id === id) ?? filteredOptions()[0] ?? res.options[0] ?? null;
  });

  createEffect(() => {
    const list = filteredOptions();
    const sel = routeStore.selectedId();
    if (list.length > 0 && (!sel || !list.some((o) => o.id === sel))) {
      routeStore.setSelectedId(list[0].id);
    }
  });

  const badgesFor = (opt: RouteOption): string[] => {
    const h = routeStore.result()?.highlights;
    if (!h) return [];
    const out: string[] = [];
    if (h.fastest === opt.id) out.push('Fastest');
    if (h.cheapest === opt.id) out.push('Cheapest');
    if (h.greenest === opt.id) out.push('Lowest CO2');
    return out;
  };

  async function handleToggleSave(opt: RouteOption) {
    const res = routeStore.result();
    if (!res) return;
    await ensureSession();
    const existingId = savedByOptId()[opt.id];
    if (existingId) {
      await api.deleteSaved(existingId);
      setSavedByOptId((prev) => {
        const next = { ...prev };
        delete next[opt.id];
        return next;
      });
      return;
    }
    const { trip } = await api.saveTrip({
      origin: res.query.origin,
      destination: res.query.destination,
      date: res.query.date,
      optionId: opt.id,
      payload: { option: opt, cities: res.cities },
    });
    setSavedByOptId((prev) => ({ ...prev, [opt.id]: trip.id }));
  }

  function updateWeight(key: keyof Weights, val: number) {
    const next = { ...routeStore.weights(), [key]: val };
    routeStore.setWeights(next);
  }

  function applyPreset(w: Weights) {
    routeStore.setWeights({ ...w });
    void runSearch(w);
  }

  function swapCities() {
    const o = routeStore.origin();
    const d = routeStore.destination();
    routeStore.setOrigin(d);
    routeStore.setDestination(o);
  }

  return (
    <div class="space-y-6">
      {/* Search & Multi-Objective Controls */}
      <section class="rounded-lg border border-slate-800 bg-[#111827] p-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runSearch();
          }}
          class="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end"
        >
          <div class="md:col-span-3">
            <label for="origin-select" class="mb-1.5 block text-xs font-medium text-slate-400">
              Origin
            </label>
            <select
              id="origin-select"
              value={routeStore.origin()}
              onChange={(e) => routeStore.setOrigin(e.currentTarget.value)}
              class="w-full rounded-md border border-slate-700 bg-[#0b1120] px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
            >
              <For each={cities()}>{(city) => <option value={city}>{city}</option>}</For>
            </select>
          </div>

          <div class="flex items-end justify-center md:col-span-1">
            <button
              type="button"
              onClick={swapCities}
              title="Swap origin and destination"
              class="w-full rounded-md border border-slate-700 bg-[#0b1120] px-2.5 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-slate-500 hover:text-slate-100"
            >
              ⇄
            </button>
          </div>

          <div class="md:col-span-3">
            <label for="dest-select" class="mb-1.5 block text-xs font-medium text-slate-400">
              Destination
            </label>
            <select
              id="dest-select"
              value={routeStore.destination()}
              onChange={(e) => routeStore.setDestination(e.currentTarget.value)}
              class="w-full rounded-md border border-slate-700 bg-[#0b1120] px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
            >
              <For each={cities()}>{(city) => <option value={city}>{city}</option>}</For>
            </select>
          </div>

          <div class="md:col-span-3">
            <label for="date-input" class="mb-1.5 block text-xs font-medium text-slate-400">
              Departure Date
            </label>
            <input
              id="date-input"
              type="date"
              value={routeStore.date()}
              onInput={(e) => routeStore.setDate(e.currentTarget.value)}
              class="w-full rounded-md border border-slate-700 bg-[#0b1120] px-3 py-2 font-mono text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div class="md:col-span-2">
            <button
              type="submit"
              disabled={loading()}
              class="w-full rounded-md bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-sky-400 disabled:opacity-60 whitespace-nowrap"
            >
              {loading() ? 'Computing…' : 'Compare Routes'}
            </button>
          </div>
        </form>

        {/* Priority Weights */}
        <div class="mt-5 border-t border-slate-800/80 pt-4">
          <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
            <span class="text-xs font-medium text-slate-400">Multi-Objective Scoring Weights</span>
            <div class="flex flex-wrap items-center gap-2">
              <For each={PRESETS}>
                {(p) => (
                  <button
                    type="button"
                    onClick={() => applyPreset(p.weights)}
                    class="rounded border border-slate-700/80 bg-[#0b1120] px-2.5 py-1 text-xs font-medium text-slate-300 transition-colors hover:border-sky-500/60 hover:text-sky-300 whitespace-nowrap"
                  >
                    {p.label}
                  </button>
                )}
              </For>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-4 md:grid-cols-4">
            <For
              each={[
                ['time', 'Time'],
                ['cost', 'Cost'],
                ['co2', 'Emissions'],
                ['transfers', 'Transfers'],
              ] as const}
            >
              {([key, label]) => (
                <div class="space-y-1">
                  <div class="flex items-center justify-between text-xs">
                    <span class="text-slate-400">{label}</span>
                    <span class="font-mono text-slate-200 tabular-nums">
                      {Math.round(routeStore.weights()[key] * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={routeStore.weights()[key]}
                    onInput={(e) => updateWeight(key, parseFloat(e.currentTarget.value))}
                    onChange={() => void runSearch()}
                    class="w-full accent-sky-400"
                  />
                </div>
              )}
            </For>
          </div>
        </div>
      </section>

      <Show when={error()}>
        {(msg) => (
          <div class="rounded-lg border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-sm text-rose-200">
            {msg()}
          </div>
        )}
      </Show>

      {/* Main Split Workspace */}
      <Show when={routeStore.result()}>
        {(res) => (
          <div class="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
            {/* Left Column: Filters & Ranked Routes */}
            <div class="space-y-4 lg:col-span-7">
              <div class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#111827] px-4 py-3 text-xs">
                <div class="flex flex-wrap items-center gap-2 text-slate-300">
                  <span class="font-semibold text-slate-100">
                    {res().query.origin} → {res().query.destination}
                  </span>
                  <span class="text-slate-600" aria-hidden="true">·</span>
                  <span class="font-mono tabular-nums">{res().stats.optionsGenerated} options</span>
                  <span class="text-slate-600" aria-hidden="true">·</span>
                  <span class="font-mono tabular-nums">{res().stats.paretoCount} Pareto</span>
                  <span class="text-slate-600" aria-hidden="true">·</span>
                  <span class="font-mono tabular-nums">{res().stats.legsBySource.scraped} scraped legs</span>
                </div>

                <Show when={routeStore.meta()}>
                  {(m) => (
                    <div class="font-mono text-[11px] text-slate-400 tabular-nums">
                      {m().ms.toFixed(1)} ms · {m().via === 'cache' ? 'Dragonfly cache hit' : `Redpanda + ${m().via.toUpperCase()}`}
                    </div>
                  )}
                </Show>
              </div>

              {/* Mode Filter Bar */}
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="flex flex-wrap items-center gap-1.5">
                  <For each={['all', 'flight', 'train', 'bus', 'taxi'] as const}>
                    {(mode) => (
                      <button
                        type="button"
                        onClick={() => setModeFilter(mode)}
                        class={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          modeFilter() === mode
                            ? 'bg-sky-500/20 text-sky-300 border border-sky-500/50'
                            : 'border border-slate-800 bg-[#111827] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {mode === 'all' ? 'All Modes' : MODE_LABEL[mode]}
                      </button>
                    )}
                  </For>
                </div>

                <label class="flex cursor-pointer items-center gap-2 text-xs text-slate-400">
                  <input
                    type="checkbox"
                    checked={paretoOnly()}
                    onChange={(e) => setParetoOnly(e.currentTarget.checked)}
                    class="accent-sky-400"
                  />
                  <span>Pareto-optimal only</span>
                </label>
              </div>

              <Show
                when={filteredOptions().length > 0}
                fallback={
                  <div class="rounded-lg border border-slate-800 bg-[#111827] p-8 text-center text-sm text-slate-400">
                    No itineraries match the selected mode or Pareto filter.
                  </div>
                }
              >
                <div class="space-y-3">
                  <For each={filteredOptions()}>
                    {(opt, idx) => (
                      <OptionCard
                        option={opt}
                        index={idx()}
                        badges={badgesFor(opt)}
                        selected={selectedOption()?.id === opt.id}
                        saved={Boolean(savedByOptId()[opt.id])}
                        onSelect={() => routeStore.setSelectedId(opt.id)}
                        onToggleSave={() => void handleToggleSave(opt)}
                      />
                    )}
                  </For>
                </div>
              </Show>
            </div>

            {/* Right Column: Interactive 3D Route Preview */}
            <div class="space-y-4 lg:sticky lg:top-6 lg:col-span-5">
              <Show when={selectedOption()}>
                {(sel) => (
                  <>
                    <RouteMap3D option={sel()} cities={res().cities} />
                    <div class="rounded-lg border border-slate-800 bg-[#111827] p-4 text-xs">
                      <div class="flex items-center justify-between border-b border-slate-800 pb-2.5">
                        <span class="font-medium text-slate-200">Selected Itinerary Telemetry</span>
                        <span class="font-mono text-sky-400 tabular-nums">
                          Score {sel().score.toFixed(1)}
                        </span>
                      </div>
                      <div class="mt-3 grid grid-cols-3 gap-3 font-mono tabular-nums">
                        <div>
                          <div class="text-[11px] text-slate-500">Duration</div>
                          <div class="mt-0.5 text-sm font-semibold text-slate-100">
                            {formatDuration(sel().totalMin)}
                          </div>
                        </div>
                        <div>
                          <div class="text-[11px] text-slate-500">Total Fare</div>
                          <div class="mt-0.5 text-sm font-semibold text-slate-100">
                            {formatInr(sel().totalPriceInr)}
                          </div>
                        </div>
                        <div>
                          <div class="text-[11px] text-slate-500">Carbon Footprint</div>
                          <div class="mt-0.5 text-sm font-semibold text-emerald-400">
                            {formatCo2(sel().totalCo2Kg)}
                          </div>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </Show>
            </div>
          </div>
        )}
      </Show>
    </div>
  );
}
