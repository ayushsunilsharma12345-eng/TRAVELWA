import { Trash2 } from 'lucide-react';
import { MODE_COLOR, MODE_LABEL } from '../lib/format';
import { PROVIDERS } from '../lib/providers';
import type { CacheStats, SearchQuery } from '../lib/types';

interface Props {
  cacheStats: CacheStats;
  cachedEntries: Array<{ key: string; query: SearchQuery; topScore: number; optionsCount: number }>;
  onToggleCache: (enabled: boolean) => void;
  onClearCache: () => void;
}

export default function ProvidersCacheView({
  cacheStats,
  cachedEntries,
  onToggleCache,
  onClearCache,
}: Props) {
  return (
    <div className="space-y-8">
      {/* Cache Engine Controls & Metrics */}
      <section className="rounded-lg border border-slate-800 bg-[#111827] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">Route Cache & Benchmark Telemetry</h2>
            <p className="mt-0.5 text-sm text-slate-400">
              Deterministic query-weight SHA-style key caching for instant repeat lookups.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onToggleCache(!cacheStats.enabled)}
              className={`rounded-md border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                cacheStats.enabled
                  ? 'border-sky-500/60 bg-sky-500/15 text-sky-300'
                  : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
              }`}
            >
              Cache: {cacheStats.enabled ? 'Enabled' : 'Bypassed'}
            </button>
            <button
              type="button"
              onClick={onClearCache}
              className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-slate-600 hover:text-slate-100 whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Cache
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-800 pt-5 sm:grid-cols-4">
          <div>
            <div className="text-xs text-slate-400">Cache Hit Rate</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-slate-100 tabular-nums">
              {cacheStats.hitRate.toFixed(1)}%
            </div>
            <div className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
              {cacheStats.hits} hits · {cacheStats.misses} misses
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Stored Keys</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-slate-100 tabular-nums">
              {cacheStats.entries}
            </div>
            <div className="mt-0.5 text-xs text-slate-500">Unique query signatures</div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Avg Cache Lookup</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-emerald-400 tabular-nums">
              {cacheStats.avgCacheMs > 0 ? `${cacheStats.avgCacheMs.toFixed(1)} ms` : '—'}
            </div>
            <div className="mt-0.5 text-xs text-slate-500">Memory read latency</div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Avg Graph Compute</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-sky-400 tabular-nums">
              {cacheStats.avgComputeMs > 0 ? `${cacheStats.avgComputeMs.toFixed(1)} ms` : '—'}
            </div>
            <div className="mt-0.5 text-xs text-slate-500">Full Pareto + hub scan</div>
          </div>
        </div>

        {cachedEntries.length > 0 && (
          <div className="mt-5 border-t border-slate-800 pt-4">
            <h3 className="text-xs font-medium text-slate-400">Active Cache Keys</h3>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-500">
                    <th className="py-2 pr-4 font-medium">Cache Key</th>
                    <th className="py-2 pr-4 font-medium">Corridor</th>
                    <th className="py-2 pr-4 font-medium">Date</th>
                    <th className="py-2 pr-4 text-right font-medium">Options</th>
                    <th className="py-2 text-right font-medium">Top Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {cachedEntries.map((entry) => (
                    <tr key={entry.key} className="hover:bg-slate-800/30">
                      <td className="py-2 pr-4 font-mono text-sky-400">{entry.key}</td>
                      <td className="py-2 pr-4 text-slate-200">
                        {entry.query.origin} → {entry.query.destination}
                      </td>
                      <td className="py-2 pr-4 font-mono text-slate-400 tabular-nums">{entry.query.date}</td>
                      <td className="py-2 pr-4 text-right font-mono text-slate-300 tabular-nums">
                        {entry.optionsCount}
                      </td>
                      <td className="py-2 text-right font-mono text-slate-100 tabular-nums">
                        {entry.topScore.toFixed(1)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Multi-Modal Transport Providers Registry */}
      <section className="rounded-lg border border-slate-800 bg-[#111827] p-5">
        <h2 className="text-lg font-semibold text-slate-100">Connected Transport Providers</h2>
        <p className="mt-0.5 text-sm text-slate-400">
          Simulated trunk carriers and scraped bus fixture timetables evaluated per search.
        </p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Provider</th>
                <th className="py-2.5 pr-4 font-medium">Mode</th>
                <th className="py-2.5 pr-4 font-medium">Source</th>
                <th className="py-2.5 pr-4 font-medium">Coverage</th>
                <th className="py-2.5 pr-4 text-right font-medium">Cruise Speed</th>
                <th className="py-2.5 pr-4 text-right font-medium">CO₂ / km</th>
                <th className="py-2.5 text-right font-medium">Routing</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {PROVIDERS.map((p) => (
                <tr key={p.name} className="hover:bg-slate-800/30">
                  <td className="py-3 pr-4 font-medium text-slate-100">{p.name}</td>
                  <td className="py-3 pr-4">
                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-300">
                      <span
                        className="inline-block h-2 w-2 rounded-xs"
                        style={{ backgroundColor: MODE_COLOR[p.mode] }}
                      />
                      {MODE_LABEL[p.mode]}
                    </span>
                  </td>
                  <td className="py-3 pr-4 font-mono text-xs text-slate-400">{p.source}</td>
                  <td className="py-3 pr-4 text-xs text-slate-400">{p.coverage}</td>
                  <td className="py-3 pr-4 text-right font-mono text-xs text-slate-200 tabular-nums">
                    {p.avgSpeedKmh} km/h
                  </td>
                  <td className="py-3 pr-4 text-right font-mono text-xs text-emerald-400 tabular-nums">
                    {p.co2PerKmKg.toFixed(3)} kg
                  </td>
                  <td className="py-3 text-right text-xs text-slate-400">
                    {p.directOnly ? 'Direct legs' : 'Hub-connectable'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
