import type { TransportMode } from './types';

export const MODE_COLOR: Record<TransportMode, string> = {
  flight: '#38bdf8',
  train: '#34d399',
  bus: '#f59e0b',
  taxi: '#a78bfa',
};

export const MODE_LABEL: Record<TransportMode, string> = {
  flight: 'Flight',
  train: 'Rail',
  bus: 'Coach',
  taxi: 'Cab',
};

export function formatDuration(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatClock(totalMin: number): string {
  const dayOffset = Math.floor(totalMin / 1440);
  const m = ((totalMin % 1440) + 1440) % 1440;
  const hh = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(Math.round(m % 60)).padStart(2, '0');
  return dayOffset > 0 ? `${hh}:${mm} +${dayOffset}d` : `${hh}:${mm}`;
}

export function formatInr(amount: number): string {
  return '₹' + Math.round(amount).toLocaleString('en-IN');
}

export function formatCo2(kg: number): string {
  return `${kg.toFixed(1)} kg CO₂`;
}

export function tomorrowIso(): string {
  return new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
}
