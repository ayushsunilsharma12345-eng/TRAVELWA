import { createSignal, For, onMount, Show } from 'solid-js';
import { api, type TelemetryResponse } from '../lib/api';
import { auth } from '../lib/auth';
import { MODE_LABEL } from '../lib/format';

export default function TelemetryPage() {
  const [data, setData] = createSignal<TelemetryResponse | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [adminNotice, setAdminNotice] = createSignal<string | null>(null);
  const [busyAction, setBusyAction] = createSignal(false);

  async function refresh() {
    setLoading(true);
    try {
      const res = await api.telemetry();
      setData(res);
    } catch (err) {
      setAdminNotice(err instanceof Error ? err.message : 'Unable to load telemetry');
    } finally {
      setLoading(false);
    }
  }

  onMount(() => {
    void refresh();
  });

  async function handleToggleCache() {
    const current = data()?.cache.enabled ?? true;
    setBusyAction(true);
    setAdminNotice(null);
    try {
      await api.toggleCache(!current);
      await refresh();
    } catch (err) {
      setAdminNotice(err instanceof Error ? err.message : 'Admin role required');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleClearCache() {
    setBusyAction(true);
    setAdminNotice(null);
    try {
      await api.clearCache();
      await refresh();
      setAdminNotice('Dragonfly route cache cleared.');
    } catch (err) {
      setAdminNotice(err instanceof Error ? err.message : 'Admin role required');
    } finally {
      setBusyAction(false);
    }
  }

  return (
    <div class="space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="font-display text-xl font-semibold text-slate-100">
            Infrastructure Telemetry & Provider Registry
          </h1>
          <p class="mt-1 text-sm text-slate-400">
            Live metrics from Elysia (Bun), Dragonfly cache, Redpanda event worker, Neon Drizzle repository, and Playwright bus scraper.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          class="rounded-md border border-slate-700 bg-[#111827] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500"
        >
          {loading() ? 'Refreshing…' : 'Refresh Metrics'}
        </button>
      </div>

      <Show when={adminNotice()}>
        {(msg) => (
          <div class="rounded-lg border border-slate-700 bg-[#111827] px-4 py-2.5 text-xs text-slate-200">
            {msg()}
          </div>
        )}
      </Show>

      <Show when={data()}>
        {(t) => (
          <>
            {/* Stack Architecture Summary */}
            <section class="grid grid-cols-1 gap-4 md:grid-cols-5">
              <For
                each={[
                  ['API Runtime', t().infrastructure.runtime],
                  ['Frontend', t().infrastructure.frontend],
                  ['Database / ORM', t().infrastructure.database],
                  ['Cache / PubSub', t().infrastructure.cache],
                  ['Event Stream', t().infrastructure.queue],
                ] as const}
              >
                {([title, val]) => (
                  <div class="rounded-lg border border-slate-800 bg-[#111827] p-4">
                    <div class="text-[11px] font-medium text-slate-500">{title}</div>
                    <div class="mt-1.5 text-xs font-medium text-slate-100">{val}</div>
                  </div>
                )}
              </For>
            </section>

            {/* Cache Telemetry + RBAC Controls */}
            <section class="rounded-lg border border-slate-800 bg-[#111827] p-5">
              <div class="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-3">
                <div>
                  <h2 class="text-sm font-semibold text-slate-100">Dragonfly Cache Performance</h2>
                  <p class="mt-0.5 text-xs text-slate-400">
                    Role: <span class="font-mono text-slate-200">{auth.user()?.role ?? 'anonymous'}</span> ·{' '}
                    State: <span class="font-mono text-sky-400">{t().cache.enabled ? 'ENABLED' : 'BYPASSED'}</span>
                  </p>
                </div>
                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyAction()}
                    onClick={() => void handleToggleCache()}
                    class="rounded-md border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-sky-500 disabled:opacity-50"
                  >
                    {t().cache.enabled ? 'Bypass Cache (Admin)' : 'Enable Cache (Admin)'}
                  </button>
                  <button
                    type="button"
                    disabled={busyAction()}
                    onClick={() => void handleClearCache()}
                    class="rounded-md border border-rose-500/40 bg-rose-950/30 px-3 py-1.5 text-xs font-medium text-rose-200 transition-colors hover:bg-rose-950/60 disabled:opacity-50"
                  >
                    Flush Cache (Admin)
                  </button>
                </div>
              </div>

              <div class="mt-4 grid grid-cols-2 gap-4 font-mono tabular-nums md:grid-cols-5">
                <div>
                  <div class="text-[11px] text-slate-500">Cache Hits</div>
                  <div class="mt-1 text-lg font-semibold text-emerald-400">{t().cache.hits}</div>
                </div>
                <div>
                  <div class="text-[11px] text-slate-500">Cache Misses</div>
                  <div class="mt-1 text-lg font-semibold text-amber-400">{t().cache.misses}</div>
                </div>
                <div>
                  <div class="text-[11px] text-slate-500">Hit Rate</div>
                  <div class="mt-1 text-lg font-semibold text-slate-100">{t().cache.hitRate}%</div>
                </div>
                <div>
                  <div class="text-[11px] text-slate-500">Avg Cache Latency</div>
                  <div class="mt-1 text-lg font-semibold text-sky-400">{t().cache.avgCacheMs} ms</div>
                </div>
                <div>
                  <div class="text-[11px] text-slate-500">Avg Worker Compute</div>
                  <div class="mt-1 text-lg font-semibold text-slate-200">{t().cache.avgComputeMs} ms</div>
                </div>
              </div>
            </section>

            {/* Providers Table */}
            <section class="overflow-x-auto rounded-lg border border-slate-800 bg-[#111827]">
              <div class="border-b border-slate-800 px-4 py-3 text-xs font-medium text-slate-300">
                Adapter Registry (Simulated Graph + Playwright Scraped Fixture)
              </div>
              <table class="w-full border-collapse text-left text-xs">
                <thead>
                  <tr class="border-b border-slate-800 text-slate-400">
                    <th class="px-4 py-2.5 font-medium">Provider</th>
                    <th class="px-4 py-2.5 font-medium">Mode</th>
                    <th class="px-4 py-2.5 font-medium">Source</th>
                    <th class="px-4 py-2.5 font-medium">Coverage</th>
                    <th class="px-4 py-2.5 font-medium">Speed</th>
                    <th class="px-4 py-2.5 font-medium">CO2 / km</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-800/70">
                  <For each={t().providers}>
                    {(p) => (
                      <tr>
                        <td class="px-4 py-2.5 font-medium text-slate-100">{p.name}</td>
                        <td class="px-4 py-2.5 text-slate-300">{MODE_LABEL[p.mode]}</td>
                        <td class="px-4 py-2.5 font-mono text-sky-400">{p.source}</td>
                        <td class="px-4 py-2.5 text-slate-400">{p.coverage}</td>
                        <td class="px-4 py-2.5 font-mono text-slate-200 tabular-nums">{p.avgSpeedKmh} km/h</td>
                        <td class="px-4 py-2.5 font-mono text-emerald-400 tabular-nums">{p.co2PerKmKg} kg</td>
                      </tr>
                    )}
                  </For>
                </tbody>
              </table>
            </section>

            {/* Recent Searches + Prometheus Preview */}
            <div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <section class="overflow-x-auto rounded-lg border border-slate-800 bg-[#111827]">
                <div class="border-b border-slate-800 px-4 py-3 text-xs font-medium text-slate-300">
                  Recent Search Runs (Drizzle Repository)
                </div>
                <table class="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr class="border-b border-slate-800 text-slate-400">
                      <th class="px-4 py-2 font-medium">Corridor</th>
                      <th class="px-4 py-2 font-medium">Date</th>
                      <th class="px-4 py-2 font-medium">Status</th>
                      <th class="px-4 py-2 text-right font-medium">Compute</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-800/70">
                    <For each={t().recentSearches}>
                      {(s) => (
                        <tr>
                          <td class="px-4 py-2 text-slate-200">
                            {s.origin} → {s.destination}
                          </td>
                          <td class="px-4 py-2 font-mono text-slate-400 tabular-nums">{s.date}</td>
                          <td class="px-4 py-2 font-mono text-sky-400">{s.status}</td>
                          <td class="px-4 py-2 text-right font-mono text-slate-300 tabular-nums">
                            {s.computeMs !== null ? `${s.computeMs} ms` : 'pending'}
                          </td>
                        </tr>
                      )}
                    </For>
                  </tbody>
                </table>
              </section>

              <section class="rounded-lg border border-slate-800 bg-[#111827] p-4">
                <div class="mb-2 flex items-center justify-between text-xs">
                  <span class="font-medium text-slate-300">Prometheus `/metrics` Exposition (prom-client)</span>
                  <a href="/metrics" target="_blank" class="font-mono text-sky-400 hover:underline">
                    Open Raw
                  </a>
                </div>
                <pre class="max-h-64 overflow-auto rounded border border-slate-800 bg-[#0b1120] p-3 font-mono text-[11px] leading-relaxed text-slate-300">
                  {t().prometheusPreview}
                </pre>
              </section>
            </div>
          </>
        )}
      </Show>
    </div>
  );
}
