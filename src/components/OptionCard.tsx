import { Bookmark, BookmarkCheck, ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';
import { MODE_COLOR, MODE_LABEL, formatClock, formatCo2, formatDuration, formatInr } from '../lib/format';
import { MIN_LAYOVER_MIN } from '../lib/optimizer';
import type { RouteOption } from '../lib/types';

interface Props {
  option: RouteOption;
  index: number;
  badges: string[];
  selected: boolean;
  saved: boolean;
  onSelect: () => void;
  onToggleSave: () => void;
}

export default function OptionCard({
  option,
  index,
  badges,
  selected,
  saved,
  onSelect,
  onToggleSave,
}: Props) {
  const [expanded, setExpanded] = useState(index === 0);

  const firstLeg = option.legs[0];
  const lastLeg = option.legs[option.legs.length - 1];
  const arrivalMin =
    option.legs.length === 1
      ? firstLeg.departMin + firstLeg.durationMin
      : firstLeg.departMin + option.totalMin;

  const viaCity = option.legs.length > 1 ? option.legs[0].to : null;
  let layoverMin = 0;
  if (option.legs.length === 2) {
    const a = option.legs[0];
    const b = option.legs[1];
    const arrivalA = a.departMin + a.durationMin;
    layoverMin = (((b.departMin - arrivalA) % 1440) + 1440) % 1440;
    if (layoverMin < MIN_LAYOVER_MIN) layoverMin += 1440;
  }

  return (
    <div
      className={`rounded-lg border transition-colors duration-150 ${
        selected
          ? 'border-sky-500/80 bg-[#0f1d32]'
          : 'border-slate-800 bg-[#111827] hover:border-slate-700'
      }`}
    >
      <div
        role="button"
        tabIndex={0}
        onClick={onSelect}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect();
          }
        }}
        className="w-full cursor-pointer p-4 text-left focus-visible:outline-2 focus-visible:outline-sky-400"
      >
        {/* Quiet 1-line unboxed metadata lead-in (zero-pill discipline) */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-slate-400">
            <span className="font-mono font-semibold text-slate-300 tabular-nums">
              #{index + 1}
            </span>
            <span aria-hidden="true">·</span>
            <span>{viaCity ? `1 stop via ${viaCity}` : 'Direct route'}</span>
            {badges.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-sky-400">{badges.join(' · ')}</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              Score <strong className="text-slate-100">{option.score.toFixed(1)}</strong>
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSave();
              }}
              aria-label={saved ? 'Remove from saved trips' : 'Save trip'}
              className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-sky-400 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              {saved ? (
                <BookmarkCheck className="h-4 w-4 text-sky-400" />
              ) : (
                <Bookmark className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Primary itinerary row */}
        <div className="mt-2.5 flex flex-wrap items-baseline justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="font-mono text-base font-semibold text-slate-100 tabular-nums">
              {formatClock(firstLeg.departMin)} – {formatClock(arrivalMin)}
            </span>
            <span className="text-xs text-slate-400">
              {option.legs.map((l) => MODE_LABEL[l.mode]).join(' + ')}
            </span>
          </div>

          <div className="flex items-baseline gap-5 font-mono tabular-nums">
            <span className="text-sm text-slate-200">{formatDuration(option.totalMin)}</span>
            <span className="text-base font-semibold text-slate-50">
              {formatInr(option.totalPriceInr)}
            </span>
            <span className="text-xs text-emerald-400">{formatCo2(option.totalCo2Kg)}</span>
          </div>
        </div>

        {/* Compact leg summary + expand toggle */}
        <div className="mt-2.5 flex items-center justify-between gap-3 border-t border-slate-800/80 pt-2.5 text-xs text-slate-400">
          <div className="flex flex-wrap items-center gap-2">
            {option.legs.map((leg, i) => (
              <span key={`${leg.provider}-${i}`} className="flex items-center gap-1.5">
                {i > 0 && <span className="text-slate-600" aria-hidden="true">→</span>}
                <span
                  className="inline-block h-2 w-2 rounded-xs"
                  style={{ backgroundColor: MODE_COLOR[leg.mode] }}
                />
                <span className="text-slate-300">{leg.provider}</span>
                <span className="text-slate-500">({leg.source})</span>
              </span>
            ))}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setExpanded((v) => !v);
            }}
            className="flex items-center gap-1 text-xs font-medium text-slate-400 transition-colors hover:text-slate-200 whitespace-nowrap shrink-0"
          >
            {expanded ? 'Hide legs' : 'Leg details'}
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Expanded leg-by-leg schedule */}
      {expanded && (
        <div className="border-t border-slate-800/80 px-4 py-3 text-xs">
          <div className="space-y-2.5">
            {option.legs.map((leg, i) => (
              <div key={`${leg.provider}-${leg.departMin}-${i}`}>
                {i === 1 && layoverMin > 0 && (
                  <div className="mb-2.5 flex items-center gap-2 text-[11px] text-amber-400/90">
                    <span>Transfer in {leg.from}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatDuration(layoverMin)} layover</span>
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 text-slate-300">
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-block h-2 w-2 rounded-xs shrink-0"
                      style={{ backgroundColor: MODE_COLOR[leg.mode] }}
                    />
                    <span className="font-medium text-slate-100">
                      {leg.from} → {leg.to}
                    </span>
                    <span className="text-slate-500" aria-hidden="true">·</span>
                    <span>{leg.provider}</span>
                    <span className="text-slate-500">({MODE_LABEL[leg.mode]})</span>
                  </div>
                  <div className="flex items-center gap-4 font-mono text-slate-400 tabular-nums">
                    <span>
                      {formatClock(leg.departMin)} → {formatClock(leg.departMin + leg.durationMin)}
                    </span>
                    <span>{formatDuration(leg.durationMin)}</span>
                    <span className="text-slate-200">{formatInr(leg.priceInr)}</span>
                    <span>{leg.co2Kg.toFixed(1)} kg</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-2.5 flex items-center justify-between border-t border-slate-800/60 pt-2 text-[11px] text-slate-500">
            <span>
              Terminus: {lastLeg.to} · {option.pareto ? 'Non-dominated Pareto optimal' : 'Weighted alternative'}
            </span>
            <span className="font-mono tabular-nums">
              {option.legs.length} {option.legs.length === 1 ? 'leg' : 'legs'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
