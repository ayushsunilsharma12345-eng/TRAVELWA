import { Elysia } from 'elysia';
import { haversineKm, normalizeCity } from '../services/cities.ts';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededFloat(seed: number, offset: number): number {
  const x = Math.sin(seed + offset * 9301) * 10000;
  return x - Math.floor(x);
}

export function renderBusFixtureHtml(fromInput: string, toInput: string, dateInput: string): string {
  const from = normalizeCity(fromInput) || 'Solapur';
  const to = normalizeCity(toInput) || 'Pune';
  const date = dateInput.replace(/[^0-9-]/g, '').slice(0, 10) || '2026-12-02';

  const km = haversineKm(from, to);
  const rows: Array<{ depart: number; duration: number; price: number; co2: number }> = [];

  if (from !== to && km > 0 && km <= 1100) {
    const seed = hashSeed(`bus:${from}:${to}:${date}`);
    const roadKm = km * 1.25;
    [420, 810, 1290].forEach((baseDepart, idx) => {
      const depart = (baseDepart + Math.round(seededFloat(seed, 40 + idx) * 25)) % 1440;
      const duration = Math.round((roadKm / 58) * 60 + 20);
      const price = Math.round((160 + roadKm * 1.05 + seededFloat(seed, 50 + idx) * 120) / 10) * 10;
      const co2 = Math.round(roadKm * 0.042 * 10) / 10;
      rows.push({ depart, duration, price, co2 });
    });
  }

  const trHtml = rows
    .map(
      (r) =>
        `<tr data-depart="${r.depart}" data-duration="${r.duration}" data-price="${r.price}" data-co2="${r.co2}">
          <td>ScrapeBus</td><td>${escapeHtml(from)}</td><td>${escapeHtml(to)}</td>
          <td>${r.depart}</td><td>${r.duration}</td><td>${r.price}</td><td>${r.co2}</td>
        </tr>`,
    )
    .join('');

  return `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8" /><title>ScrapeBus Fixture Timetable</title></head>
  <body>
    <h1>ScrapeBus Timetable: ${escapeHtml(from)} to ${escapeHtml(to)} (${escapeHtml(date)})</h1>
    <table id="trips">
      <thead><tr><th>Provider</th><th>From</th><th>To</th><th>Depart</th><th>Duration</th><th>INR</th><th>CO2</th></tr></thead>
      <tbody>${trHtml}</tbody>
    </table>
  </body>
</html>`;
}

export const fixtureRoutes = new Elysia().get('/demo/fixtures/bus', ({ query, set }) => {
  set.headers['content-type'] = 'text/html; charset=utf-8';
  return renderBusFixtureHtml(
    String(query.from || ''),
    String(query.to || ''),
    String(query.date || '2026-12-02'),
  );
});
