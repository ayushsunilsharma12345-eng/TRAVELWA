import { useState } from 'react';
import { MODE_COLOR, MODE_LABEL, formatCo2, formatDuration, formatInr } from '../lib/format';
import type { RouteOption } from '../lib/types';

interface Props {
  options: RouteOption[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export default function ParetoChart({ options, selectedId, onSelect }: Props) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  if (options.length === 0) {
    return (
      <div className="rounded-lg border border-slate-800 bg-[#111827] p-8 text-center text-sm text-slate-400">
        No route options to plot.
      </div>
    );
  }

  const width = 760;
  const height = 380;
  const pad = { top: 28, right: 28, bottom: 52, left: 72 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const times = options.map((o) => o.totalMin);
  const prices = options.map((o) => o.totalPriceInr);
  const co2s = options.map((o) => o.totalCo2Kg);

  const minT = Math.min(...times);
  const maxT = Math.max(...times);
  const minP = Math.min(...prices);
  const maxP = Math.max(...prices);
  const minC = Math.min(...co2s);
  const maxC = Math.max(...co2s);

  const sx = (t: number) =>
    pad.left + (maxT === minT ? plotW / 2 : ((t - minT) / (maxT - minT)) * plotW);
  const sy = (p: number) =>
    pad.top + plotH - (maxP === minP ? plotH / 2 : ((p - minP) / (maxP - minP)) * plotH);
  const sr = (c: number) =>
    5.5 + (maxC === minC ? 3 : ((c - minC) / (maxC - minC)) * 6.5);

  const paretoPts = options
    .filter((o) => o.pareto)
    .sort((a, b) => a.totalMin - b.totalMin || b.totalPriceInr - a.totalPriceInr);

  const paretoPath =
    paretoPts.length >= 2
      ? paretoPts.map((o, i) => `${i === 0 ? 'M' : 'L'} ${sx(o.totalMin).toFixed(1)} ${sy(o.totalPriceInr).toFixed(1)}`).join(' ')
      : '';

  const activeOpt =
    options.find((o) => o.id === hoveredId) ??
    options.find((o) => o.id === selectedId) ??
    options[0];

  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => minT + f * (maxT - minT));
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => minP + f * (maxP - minP));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-800 bg-[#111827] px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-3 text-slate-300">
          <span className="font-medium text-slate-100">
            {activeOpt.legs.map((l) => l.provider).join(' → ')}
          </span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{formatDuration(activeOpt.totalMin)}</span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-slate-100">{formatInr(activeOpt.totalPriceInr)}</span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-emerald-400">{formatCo2(activeOpt.totalCo2Kg)}</span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="text-sky-400">{activeOpt.pareto ? 'Pareto-optimal' : 'Dominated option'}</span>
        </div>
        <span className="text-slate-500">Point radius scales with CO₂ emissions</span>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-800 bg-[#111827] p-4">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[540px]" role="img" aria-label="Pareto Trade-Off Matrix">
          {/* Grid lines */}
          {yTicks.map((val, idx) => {
            const y = sy(val);
            return (
              <g key={`y-${idx}`}>
                <line x1={pad.left} y1={y} x2={width - pad.right} y2={y} stroke="#1e293b" strokeWidth="1" />
                <text
                  x={pad.left - 10}
                  y={y + 4}
                  textAnchor="end"
                  fill="#94a3b8"
                  fontSize="11"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {formatInr(val)}
                </text>
              </g>
            );
          })}

          {xTicks.map((val, idx) => {
            const x = sx(val);
            return (
              <g key={`x-${idx}`}>
                <line x1={x} y1={pad.top} x2={x} y2={height - pad.bottom} stroke="#1e293b" strokeWidth="1" />
                <text
                  x={x}
                  y={height - pad.bottom + 20}
                  textAnchor="middle"
                  fill="#94a3b8"
                  fontSize="11"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {formatDuration(val)}
                </text>
              </g>
            );
          })}

          {/* Axis labels */}
          <text
            x={pad.left + plotW / 2}
            y={height - 10}
            textAnchor="middle"
            fill="#64748b"
            fontSize="11"
          >
            Total Journey Duration
          </text>
          <text
            x={18}
            y={pad.top + plotH / 2}
            textAnchor="middle"
            fill="#64748b"
            fontSize="11"
            transform={`rotate(-90 18 ${pad.top + plotH / 2})`}
          >
            Total Fare (INR)
          </text>

          {/* Pareto Frontier line */}
          {paretoPath && (
            <path
              d={paretoPath}
              fill="none"
              stroke="#38bdf8"
              strokeWidth="1.5"
              strokeDasharray="5 4"
              opacity="0.7"
            />
          )}

          {/* Data points */}
          {options.map((opt) => {
            const cx = sx(opt.totalMin);
            const cy = sy(opt.totalPriceInr);
            const r = sr(opt.totalCo2Kg);
            const isSelected = opt.id === selectedId;
            const color = MODE_COLOR[opt.legs[0].mode];
            return (
              <g
                key={opt.id}
                className="cursor-pointer"
                onClick={() => onSelect(opt.id)}
                onMouseEnter={() => setHoveredId(opt.id)}
                onMouseLeave={() => setHoveredId(null)}
              >
                {opt.pareto && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={r + 4}
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth={isSelected ? '2' : '1'}
                    opacity={isSelected ? 1 : 0.65}
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill={color}
                  fillOpacity={opt.pareto ? 0.9 : 0.45}
                  stroke={isSelected ? '#ffffff' : '#0b1120'}
                  strokeWidth={isSelected ? '2' : '1.5'}
                />
              </g>
            );
          })}
        </svg>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-4 border-t border-slate-800 pt-3 text-xs text-slate-400">
          <div className="flex flex-wrap items-center gap-4">
            {(['flight', 'train', 'bus', 'taxi'] as const).map((m) => (
              <span key={m} className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: MODE_COLOR[m] }} />
                <span>{MODE_LABEL[m]} primary</span>
              </span>
            ))}
          </div>
          <span className="text-sky-400">Dashed blue curve traces non-dominated Pareto frontier</span>
        </div>
      </div>
    </div>
  );
}
