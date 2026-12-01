import { createMemo, createSignal, For, Show } from 'solid-js';
import { MODE_COLOR, MODE_LABEL, formatCo2, formatDuration, formatInr } from '../lib/format';
import type { RouteOption } from '../lib/types';

interface Props {
  options: RouteOption[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export default function ParetoChart(props: Props) {
  const [hoveredId, setHoveredId] = createSignal<string | null>(null);

  const width = 760;
  const height = 380;
  const pad = { top: 28, right: 28, bottom: 52, left: 72 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const bounds = createMemo(() => {
    const opts = props.options;
    const times = opts.map((o) => o.totalMin);
    const prices = opts.map((o) => o.totalPriceInr);
    const co2s = opts.map((o) => o.totalCo2Kg);
    return {
      minT: Math.min(...times),
      maxT: Math.max(...times),
      minP: Math.min(...prices),
      maxP: Math.max(...prices),
      minC: Math.min(...co2s),
      maxC: Math.max(...co2s),
    };
  });

  const sx = (t: number) => {
    const { minT, maxT } = bounds();
    return pad.left + (maxT === minT ? plotW / 2 : ((t - minT) / (maxT - minT)) * plotW);
  };
  const sy = (p: number) => {
    const { minP, maxP } = bounds();
    return pad.top + plotH - (maxP === minP ? plotH / 2 : ((p - minP) / (maxP - minP)) * plotH);
  };
  const sr = (c: number) => {
    const { minC, maxC } = bounds();
    return 5.5 + (maxC === minC ? 3 : ((c - minC) / (maxC - minC)) * 6.5);
  };

  const paretoPath = createMemo(() => {
    const pts = props.options
      .filter((o) => o.pareto)
      .sort((a, b) => a.totalMin - b.totalMin || b.totalPriceInr - a.totalPriceInr);
    if (pts.length < 2) return '';
    return pts
      .map((o, i) => `${i === 0 ? 'M' : 'L'} ${sx(o.totalMin).toFixed(1)} ${sy(o.totalPriceInr).toFixed(1)}`)
      .join(' ');
  });

  const activeOpt = createMemo(
    () =>
      props.options.find((o) => o.id === hoveredId()) ??
      props.options.find((o) => o.id === props.selectedId) ??
      props.options[0],
  );

  const xTicks = createMemo(() => {
    const { minT, maxT } = bounds();
    return [0, 0.25, 0.5, 0.75, 1].map((f) => minT + f * (maxT - minT));
  });
  const yTicks = createMemo(() => {
    const { minP, maxP } = bounds();
    return [0, 0.25, 0.5, 0.75, 1].map((f) => minP + f * (maxP - minP));
  });

  return (
    <Show
      when={props.options.length > 0}
      fallback={
        <div class="rounded-lg border border-slate-800 bg-[#111827] p-8 text-center text-sm text-slate-400">
          Run a route search in the Route Planner to inspect the Pareto frontier.
        </div>
      }
    >
      <div class="space-y-4">
        <Show when={activeOpt()}>
          {(opt) => (
            <div class="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-800 bg-[#111827] px-4 py-3 text-xs">
              <div class="flex flex-wrap items-center gap-3 text-slate-300">
                <span class="font-medium text-slate-100">
                  {opt().legs.map((l) => l.provider).join(' → ')}
                </span>
                <span class="text-slate-600" aria-hidden="true">·</span>
                <span class="font-mono tabular-nums">{formatDuration(opt().totalMin)}</span>
                <span class="text-slate-600" aria-hidden="true">·</span>
                <span class="font-mono tabular-nums text-slate-100">{formatInr(opt().totalPriceInr)}</span>
                <span class="text-slate-600" aria-hidden="true">·</span>
                <span class="font-mono tabular-nums text-emerald-400">{formatCo2(opt().totalCo2Kg)}</span>
                <span class="text-slate-600" aria-hidden="true">·</span>
                <span class="text-sky-400">{opt().pareto ? 'Pareto-optimal' : 'Dominated option'}</span>
              </div>
              <span class="text-slate-500">Click any point to open in Route Planner</span>
            </div>
          )}
        </Show>

        <div class="overflow-x-auto rounded-lg border border-slate-800 bg-[#111827] p-4">
          <svg viewBox={`0 0 ${width} ${height}`} class="w-full min-w-[540px]" role="img" aria-label="Pareto Trade-Off Matrix">
            <For each={yTicks()}>
              {(val) => (
                <g>
                  <line x1={pad.left} y1={sy(val)} x2={width - pad.right} y2={sy(val)} stroke="#1e293b" stroke-width="1" />
                  <text
                    x={pad.left - 10}
                    y={sy(val) + 4}
                    text-anchor="end"
                    fill="#94a3b8"
                    font-size="11"
                    font-family="JetBrains Mono, monospace"
                  >
                    {formatInr(val)}
                  </text>
                </g>
              )}
            </For>

            <For each={xTicks()}>
              {(val) => (
                <g>
                  <line x1={sx(val)} y1={pad.top} x2={sx(val)} y2={height - pad.bottom} stroke="#1e293b" stroke-width="1" />
                  <text
                    x={sx(val)}
                    y={height - pad.bottom + 20}
                    text-anchor="middle"
                    fill="#94a3b8"
                    font-size="11"
                    font-family="JetBrains Mono, monospace"
                  >
                    {formatDuration(val)}
                  </text>
                </g>
              )}
            </For>

            <text x={pad.left + plotW / 2} y={height - 10} text-anchor="middle" fill="#64748b" font-size="11">
              Total Journey Duration
            </text>
            <text
              x={18}
              y={pad.top + plotH / 2}
              text-anchor="middle"
              fill="#64748b"
              font-size="11"
              transform={`rotate(-90 18 ${pad.top + plotH / 2})`}
            >
              Total Fare (INR)
            </text>

            <Show when={paretoPath()}>
              <path d={paretoPath()} fill="none" stroke="#38bdf8" stroke-width="1.5" stroke-dasharray="5 4" opacity="0.7" />
            </Show>

            <For each={props.options}>
              {(opt) => {
                const isSelected = () => opt.id === props.selectedId;
                return (
                  <g
                    class="cursor-pointer"
                    onClick={() => props.onSelect(opt.id)}
                    onMouseEnter={() => setHoveredId(opt.id)}
                    onMouseLeave={() => setHoveredId(null)}
                  >
                    <Show when={opt.pareto}>
                      <circle
                        cx={sx(opt.totalMin)}
                        cy={sy(opt.totalPriceInr)}
                        r={sr(opt.totalCo2Kg) + 4}
                        fill="none"
                        stroke="#38bdf8"
                        stroke-width={isSelected() ? '2' : '1'}
                        opacity={isSelected() ? 1 : 0.65}
                      />
                    </Show>
                    <circle
                      cx={sx(opt.totalMin)}
                      cy={sy(opt.totalPriceInr)}
                      r={sr(opt.totalCo2Kg)}
                      fill={MODE_COLOR[opt.legs[0].mode]}
                      fill-opacity={opt.pareto ? 0.9 : 0.45}
                      stroke={isSelected() ? '#ffffff' : '#0b1120'}
                      stroke-width={isSelected() ? '2' : '1.5'}
                    />
                  </g>
                );
              }}
            </For>
          </svg>

          <div class="mt-3 flex flex-wrap items-center justify-between gap-4 border-t border-slate-800 pt-3 text-xs text-slate-400">
            <div class="flex flex-wrap items-center gap-4">
              <For each={['flight', 'train', 'bus', 'taxi'] as const}>
                {(m) => (
                  <span class="flex items-center gap-1.5">
                    <span class="inline-block h-2.5 w-2.5 rounded-full" style={{ 'background-color': MODE_COLOR[m] }} />
                    <span>{MODE_LABEL[m]} primary</span>
                  </span>
                )}
              </For>
            </div>
            <span class="text-sky-400">Dashed curve traces non-dominated Pareto frontier</span>
          </div>
        </div>
      </div>
    </Show>
  );
}
