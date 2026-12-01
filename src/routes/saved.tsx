import { useNavigate } from '@solidjs/router';
import { createSignal, For, onMount, Show } from 'solid-js';
import { api, type SavedTripItem } from '../lib/api';
import { auth } from '../lib/auth';
import { MODE_LABEL, formatClock, formatCo2, formatDuration, formatInr } from '../lib/format';
import { routeStore } from '../lib/routeStore';

export default function SavedTripsPage() {
  const navigate = useNavigate();
  const [trips, setTrips] = createSignal<SavedTripItem[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);

  async function loadTrips() {
    setLoading(true);
    setError(null);
    try {
      if (!auth.isAuthenticated()) {
        const sess = await api.createSession();
        auth.setSession(sess.token, sess.user);
      }
      const res = await api.listSaved();
      setTrips(res.trips);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load saved trips');
    } finally {
      setLoading(false);
    }
  }

  onMount(() => {
    void loadTrips();
  });

  function openInPlanner(item: SavedTripItem) {
    routeStore.setOrigin(item.origin);
    routeStore.setDestination(item.destination);
    routeStore.setDate(item.date);
    routeStore.setResult({
      query: { origin: item.origin, destination: item.destination, date: item.date },
      weights: routeStore.weights(),
      options: [item.payload.option],
      allOptions: [item.payload.option],
      highlights: {},
      stats: {
        optionsGenerated: 1,
        legsEvaluated: item.payload.option.legs.length,
        legsBySource: { simulated: 0, scraped: 0 },
        paretoCount: item.payload.option.pareto ? 1 : 0,
      },
      cities: item.payload.cities,
    });
    routeStore.setSelectedId(item.payload.option.id);
    navigate('/');
  }

  async function removeTrip(id: string) {
    await api.deleteSaved(id);
    setTrips((prev) => prev.filter((t) => t.id !== id));
  }

  return (
    <div class="space-y-6">
      <div class="flex flex-wrap items-baseline justify-between gap-4">
        <div>
          <h1 class="font-display text-xl font-semibold text-slate-100">Saved Trips</h1>
          <p class="mt-1 text-sm text-slate-400">
            Persisted multi-modal itineraries stored via Drizzle ORM for your active Wayline session.
          </p>
        </div>
        <span class="font-mono text-xs text-slate-400 tabular-nums">{trips().length} saved</span>
      </div>

      <Show when={error()}>
        {(msg) => (
          <div class="rounded-lg border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-sm text-rose-200">
            {msg()}
          </div>
        )}
      </Show>

      <Show when={!loading()} fallback={<div class="text-sm text-slate-400">Loading saved itineraries…</div>}>
        <Show
          when={trips().length > 0}
          fallback={
            <div class="rounded-lg border border-slate-800 bg-[#111827] p-8 text-center text-sm text-slate-400">
              No saved itineraries yet. Select Save on any route card in the Route Planner.
            </div>
          }
        >
          <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
            <For each={trips()}>
              {(item) => {
                const opt = () => item.payload.option;
                return (
                  <div class="rounded-lg border border-slate-800 bg-[#111827] p-4">
                    <div class="flex items-start justify-between gap-3">
                      <div>
                        <div class="text-sm font-semibold text-slate-100">
                          {item.origin} → {item.destination}
                        </div>
                        <div class="mt-0.5 font-mono text-xs text-slate-400 tabular-nums">
                          {item.date} · {formatClock(opt().legs[0].departMin)} departure
                        </div>
                      </div>
                      <div class="font-mono text-base font-semibold text-slate-50 tabular-nums">
                        {formatInr(opt().totalPriceInr)}
                      </div>
                    </div>

                    <div class="mt-3 flex flex-wrap items-center gap-3 font-mono text-xs text-slate-300 tabular-nums">
                      <span>{formatDuration(opt().totalMin)}</span>
                      <span class="text-slate-600" aria-hidden="true">·</span>
                      <span class="text-emerald-400">{formatCo2(opt().totalCo2Kg)}</span>
                      <span class="text-slate-600" aria-hidden="true">·</span>
                      <span class="font-sans text-slate-400">
                        {opt().legs.map((l) => `${l.provider} (${MODE_LABEL[l.mode]})`).join(' → ')}
                      </span>
                    </div>

                    <div class="mt-4 flex items-center justify-end gap-2 border-t border-slate-800 pt-3">
                      <button
                        type="button"
                        onClick={() => void removeTrip(item.id)}
                        class="rounded border border-slate-700 px-3 py-1 text-xs font-medium text-slate-400 transition-colors hover:border-rose-500/50 hover:text-rose-200"
                      >
                        Remove
                      </button>
                      <button
                        type="button"
                        onClick={() => openInPlanner(item)}
                        class="rounded bg-sky-500 px-3 py-1 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-400"
                      >
                        Inspect in 3D
                      </button>
                    </div>
                  </div>
                );
              }}
            </For>
          </div>
        </Show>
      </Show>
    </div>
  );
}
