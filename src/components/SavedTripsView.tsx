import { ArrowRight, Trash2 } from 'lucide-react';
import { MODE_COLOR, MODE_LABEL, formatClock, formatCo2, formatDuration, formatInr } from '../lib/format';
import type { SavedTrip } from '../lib/types';

interface Props {
  trips: SavedTrip[];
  onLoadTrip: (trip: SavedTrip) => void;
  onRemoveTrip: (id: string) => void;
  onGoToPlanner: () => void;
}

export default function SavedTripsView({ trips, onLoadTrip, onRemoveTrip, onGoToPlanner }: Props) {
  if (trips.length === 0) {
    return (
      <div className="rounded-lg border border-slate-800 bg-[#111827] px-6 py-16 text-center">
        <h2 className="text-lg font-semibold text-slate-100">No saved trips yet</h2>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-400">
          Bookmark any flight, rail, coach, or multi-modal itinerary from the Route Planner to compare it here later.
        </p>
        <button
          type="button"
          onClick={onGoToPlanner}
          className="mt-5 rounded-md bg-sky-500 px-4 py-2 text-sm font-medium text-slate-950 transition-colors hover:bg-sky-400"
        >
          Browse Routes
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Saved Itineraries</h2>
          <p className="text-sm text-slate-400">
            {trips.length} {trips.length === 1 ? 'route' : 'routes'} bookmarked in browser storage
          </p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {trips.map((trip) => {
          const opt = trip.option;
          const first = opt.legs[0];
          return (
            <div
              key={trip.id}
              className="flex flex-col justify-between rounded-lg border border-slate-800 bg-[#111827] p-4"
            >
              <div>
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="font-mono tabular-nums">{trip.query.date}</span>
                  <span className="font-mono tabular-nums">Score {opt.score.toFixed(1)}</span>
                </div>

                <h3 className="mt-1.5 text-base font-semibold text-slate-100">
                  {trip.query.origin} → {trip.query.destination}
                </h3>

                <div className="mt-2 flex flex-wrap items-center gap-3 font-mono text-sm tabular-nums">
                  <span className="text-slate-200">{formatDuration(opt.totalMin)}</span>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span className="font-semibold text-slate-50">{formatInr(opt.totalPriceInr)}</span>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span className="text-emerald-400">{formatCo2(opt.totalCo2Kg)}</span>
                </div>

                <div className="mt-3 space-y-1.5 border-t border-slate-800 pt-3 text-xs text-slate-400">
                  {opt.legs.map((leg, idx) => (
                    <div key={idx} className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <span
                          className="inline-block h-2 w-2 rounded-xs"
                          style={{ backgroundColor: MODE_COLOR[leg.mode] }}
                        />
                        <span className="text-slate-200">{leg.provider}</span>
                        <span>({MODE_LABEL[leg.mode]})</span>
                      </span>
                      <span className="font-mono tabular-nums">
                        {leg.from} → {leg.to} · {formatClock(leg.departMin)}
                      </span>
                    </div>
                  ))}
                  <div className="pt-1 text-[11px] text-slate-500">
                    Departs {formatClock(first.departMin)} ·{' '}
                    {opt.transfers === 0 ? 'Direct' : `${opt.transfers} transfer`}
                  </div>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-3">
                <button
                  type="button"
                  onClick={() => onRemoveTrip(trip.id)}
                  className="flex items-center gap-1.5 text-xs text-slate-400 transition-colors hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
                <button
                  type="button"
                  onClick={() => onLoadTrip(trip)}
                  className="flex items-center gap-1.5 rounded-md bg-sky-500/15 px-3 py-1.5 text-xs font-medium text-sky-300 transition-colors hover:bg-sky-500/25"
                >
                  Open in 3D Map
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
