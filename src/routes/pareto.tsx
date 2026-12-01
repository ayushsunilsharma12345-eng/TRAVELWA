import { useNavigate } from '@solidjs/router';
import { createMemo, For, Show } from 'solid-js';
import ParetoChart from '../components/ParetoChart';
import { MODE_LABEL, formatCo2, formatDuration, formatInr } from '../lib/format';
import { routeStore } from '../lib/routeStore';

export default function ParetoPage() {
  const navigate = useNavigate();
  const options = createMemo(() => routeStore.result()?.allOptions ?? []);
  const paretoOptions = createMemo(() =>
    options()
      .filter((o) => o.pareto)
      .sort((a, b) => a.totalMin - b.totalMin),
  );

  const handleSelect = (id: string) => {
    routeStore.setSelectedId(id);
    navigate('/');
  };

  return (
    <div class="space-y-6">
      <div class="flex flex-wrap items-baseline justify-between gap-4">
        <div>
          <h1 class="font-display text-xl font-semibold text-slate-100">Pareto Frontier Matrix</h1>
          <p class="mt-1 text-sm text-slate-400">
            Inspect time vs. cost vs. carbon emissions trade-offs across all generated multi-modal paths.
          </p>
        </div>
        <Show when={routeStore.result()}>
          {(res) => (
            <div class="font-mono text-xs text-slate-400 tabular-nums">
              {res().query.origin} → {res().query.destination} · {paretoOptions().length} non-dominated /{' '}
              {options().length} total
            </div>
          )}
        </Show>
      </div>

      <ParetoChart options={options()} selectedId={routeStore.selectedId()} onSelect={handleSelect} />

      <Show when={paretoOptions().length > 0}>
        <section class="overflow-x-auto rounded-lg border border-slate-800 bg-[#111827]">
          <div class="border-b border-slate-800 px-4 py-3 text-xs font-medium text-slate-300">
            Non-Dominated Pareto Frontier Routes
          </div>
          <table class="w-full border-collapse text-left text-xs">
            <thead>
              <tr class="border-b border-slate-800 text-slate-400">
                <th class="px-4 py-2.5 font-medium">Itinerary</th>
                <th class="px-4 py-2.5 font-medium">Modes</th>
                <th class="px-4 py-2.5 font-medium">Duration</th>
                <th class="px-4 py-2.5 font-medium">Fare</th>
                <th class="px-4 py-2.5 font-medium">CO2</th>
                <th class="px-4 py-2.5 font-medium">Transfers</th>
                <th class="px-4 py-2.5 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/70">
              <For each={paretoOptions()}>
                {(opt) => (
                  <tr class="hover:bg-slate-800/30">
                    <td class="px-4 py-3 text-slate-200">
                      {opt.legs.map((l) => `${l.from} → ${l.to}`).join(' · ')}
                    </td>
                    <td class="px-4 py-3 text-slate-400">
                      {opt.legs.map((l) => `${l.provider} (${MODE_LABEL[l.mode]})`).join(' + ')}
                    </td>
                    <td class="px-4 py-3 font-mono text-slate-200 tabular-nums">{formatDuration(opt.totalMin)}</td>
                    <td class="px-4 py-3 font-mono font-semibold text-slate-100 tabular-nums">
                      {formatInr(opt.totalPriceInr)}
                    </td>
                    <td class="px-4 py-3 font-mono text-emerald-400 tabular-nums">{formatCo2(opt.totalCo2Kg)}</td>
                    <td class="px-4 py-3 font-mono text-slate-300 tabular-nums">{opt.transfers}</td>
                    <td class="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSelect(opt.id)}
                        class="rounded border border-slate-700 bg-[#0b1120] px-2.5 py-1 text-xs font-medium text-sky-300 transition-colors hover:border-sky-500"
                      >
                        Inspect 3D
                      </button>
                    </td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
        </section>
      </Show>
    </div>
  );
}
