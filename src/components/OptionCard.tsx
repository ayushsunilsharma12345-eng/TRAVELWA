import { createSignal, For, Show } from 'solid-js';
import { MODE_COLOR, MODE_LABEL, formatClock, formatCo2, formatDuration, formatInr } from '../lib/format';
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

const MIN_LAYOVER_MIN = 45;

export default function OptionCard(props: Props) {
  const [expanded, setExpanded] = createSignal(props.index === 0);

  const firstLeg = () => props.option.legs[0];
  const lastLeg = () => props.option.legs[props.option.legs.length - 1];
  const arrivalMin = () =>
    props.option.legs.length === 1
      ? firstLeg().departMin + firstLeg().durationMin
      : firstLeg().departMin + props.option.totalMin;

  const viaCity = () => (props.option.legs.length > 1 ? props.option.legs[0].to : null);

  const layoverMin = () => {
    if (props.option.legs.length !== 2) return 0;
    const [a, b] = props.option.legs;
    const arrivalA = a.departMin + a.durationMin;
    let wait = (((b.departMin - arrivalA) % 1440) + 1440) % 1440;
    if (wait < MIN_LAYOVER_MIN) wait += 1440;
    return wait;
  };

  return (
    <div
      class={`rounded-lg border transition-colors duration-150 ${
        props.selected
          ? 'border-sky-500/80 bg-[#0f1d32]'
          : 'border-slate-800 bg-[#111827] hover:border-slate-700'
      }`}
    >
      <div
        role="button"
        tabindex={0}
        onClick={() => props.onSelect()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            props.onSelect();
          }
        }}
        class="w-full cursor-pointer p-4 text-left focus-visible:outline-2 focus-visible:outline-sky-400"
      >
        <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div class="flex flex-wrap items-center gap-2 text-slate-400">
            <span class="font-mono font-semibold text-slate-300 tabular-nums">#{props.index + 1}</span>
            <span aria-hidden="true">·</span>
            <span>{viaCity() ? `1 stop via ${viaCity()}` : 'Direct route'}</span>
            <Show when={props.badges.length > 0}>
              <span aria-hidden="true">·</span>
              <span class="font-medium text-sky-400">{props.badges.join(' · ')}</span>
            </Show>
          </div>

          <div class="flex items-center gap-3">
            <span class="font-mono text-xs text-slate-400 tabular-nums">
              Score <strong class="text-slate-100">{props.option.score.toFixed(1)}</strong>
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                props.onToggleSave();
              }}
              class={`rounded px-2 py-0.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                props.saved
                  ? 'bg-sky-500/20 text-sky-300'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              {props.saved ? 'Saved' : 'Save'}
            </button>
          </div>
        </div>

        <div class="mt-2.5 flex flex-wrap items-baseline justify-between gap-4">
          <div class="flex items-center gap-3">
            <span class="font-mono text-base font-semibold text-slate-100 tabular-nums">
              {formatClock(firstLeg().departMin)} – {formatClock(arrivalMin())}
            </span>
            <span class="text-xs text-slate-400">
              {props.option.legs.map((l) => MODE_LABEL[l.mode]).join(' + ')}
            </span>
          </div>

          <div class="flex items-baseline gap-5 font-mono tabular-nums">
            <span class="text-sm text-slate-200">{formatDuration(props.option.totalMin)}</span>
            <span class="text-base font-semibold text-slate-50">{formatInr(props.option.totalPriceInr)}</span>
            <span class="text-xs text-emerald-400">{formatCo2(props.option.totalCo2Kg)}</span>
          </div>
        </div>

        <div class="mt-2.5 flex items-center justify-between gap-3 border-t border-slate-800/80 pt-2.5 text-xs text-slate-400">
          <div class="flex flex-wrap items-center gap-2">
            <For each={props.option.legs}>
              {(leg, i) => (
                <span class="flex items-center gap-1.5">
                  <Show when={i() > 0}>
                    <span class="text-slate-600" aria-hidden="true">→</span>
                  </Show>
                  <span
                    class="inline-block h-2 w-2 rounded-xs"
                    style={{ 'background-color': MODE_COLOR[leg.mode] }}
                  />
                  <span class="text-slate-300">{leg.provider}</span>
                  <span class="text-slate-500">({leg.source})</span>
                </span>
              )}
            </For>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setExpanded((v) => !v);
            }}
            class="text-xs font-medium text-slate-400 transition-colors hover:text-slate-200 whitespace-nowrap shrink-0"
          >
            {expanded() ? 'Hide legs' : 'Leg details'}
          </button>
        </div>
      </div>

      <Show when={expanded()}>
        <div class="border-t border-slate-800/80 px-4 py-3 text-xs">
          <div class="space-y-2.5">
            <For each={props.option.legs}>
              {(leg, i) => (
                <div>
                  <Show when={i() === 1 && layoverMin() > 0}>
                    <div class="mb-2.5 flex items-center gap-2 text-[11px] text-amber-400/90">
                      <span>Transfer in {leg.from}</span>
                      <span aria-hidden="true">·</span>
                      <span class="font-mono tabular-nums">{formatDuration(layoverMin())} layover</span>
                    </div>
                  </Show>
                  <div class="flex flex-wrap items-center justify-between gap-2 text-slate-300">
                    <div class="flex items-center gap-2">
                      <span
                        class="inline-block h-2 w-2 rounded-xs shrink-0"
                        style={{ 'background-color': MODE_COLOR[leg.mode] }}
                      />
                      <span class="font-medium text-slate-100">
                        {leg.from} → {leg.to}
                      </span>
                      <span class="text-slate-500" aria-hidden="true">·</span>
                      <span>{leg.provider}</span>
                      <span class="text-slate-500">({MODE_LABEL[leg.mode]})</span>
                    </div>
                    <div class="flex items-center gap-4 font-mono text-slate-400 tabular-nums">
                      <span>
                        {formatClock(leg.departMin)} → {formatClock(leg.departMin + leg.durationMin)}
                      </span>
                      <span>{formatDuration(leg.durationMin)}</span>
                      <span class="text-slate-200">{formatInr(leg.priceInr)}</span>
                      <span>{leg.co2Kg.toFixed(1)} kg</span>
                    </div>
                  </div>
                </div>
              )}
            </For>
          </div>
          <div class="mt-2.5 flex items-center justify-between border-t border-slate-800/60 pt-2 text-[11px] text-slate-500">
            <span>
              Terminus: {lastLeg().to} ·{' '}
              {props.option.pareto ? 'Non-dominated Pareto optimal' : 'Weighted alternative'}
            </span>
            <span class="font-mono tabular-nums">
              {props.option.legs.length} {props.option.legs.length === 1 ? 'leg' : 'legs'}
            </span>
          </div>
        </div>
      </Show>
    </div>
  );
}
