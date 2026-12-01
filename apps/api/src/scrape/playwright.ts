import type { Browser } from 'playwright';
import { config } from '../config.ts';
import { scrapedRecords, scrapeRuns } from '../metrics.ts';
import { renderBusFixtureHtml } from '../routes/fixtures.ts';
import type { LegQuery, Provider } from '../services/providers.ts';
import type { Leg } from '../services/types.ts';

let browserPromise: Promise<Browser> | null = null;
let playwrightUnavailable = false;

async function getBrowser() {
  if (playwrightUnavailable) throw new Error('Playwright Chromium binary not installed');
  if (!browserPromise) {
    const { chromium } = await import('playwright');
    browserPromise = chromium.launch({ headless: true }).catch((err) => {
      browserPromise = null;
      playwrightUnavailable = true;
      throw err;
    });
  }
  return browserPromise;
}

export async function closeBrowser() {
  if (browserPromise) await (await browserPromise).close();
  browserPromise = null;
}

function parseFixtureHtml(html: string, from: string, to: string): Leg[] {
  const rowRegex = /<tr[^>]*data-depart="([^"]+)"[^>]*data-duration="([^"]+)"[^>]*data-price="([^"]+)"[^>]*data-co2="([^"]+)"/g;
  const legs: Leg[] = [];
  let match: RegExpExecArray | null;
  while ((match = rowRegex.exec(html)) !== null) {
    const depart = Number(match[1]);
    const duration = Number(match[2]);
    const price = Number(match[3]);
    const co2 = Number(match[4]);
    if ([depart, duration, price, co2].every(Number.isFinite)) {
      legs.push({
        provider: 'ScrapeBus',
        mode: 'bus',
        from,
        to,
        departMin: depart,
        durationMin: duration,
        priceInr: price,
        co2Kg: co2,
        source: 'scraped',
      });
    }
  }
  return legs;
}

/**
 * Scrapes the bus timetable fixture served at /demo/fixtures/bus via Playwright Chromium.
 * Falls back to direct HTML fetch of the fixture endpoint if Chromium isn't installed in the container.
 */
export function makeScrapedBusProvider(baseUrl = config.scraperBaseUrl): Provider {
  return {
    name: 'ScrapeBus',
    mode: 'bus',
    source: 'scraped',
    directOnly: true,
    coverage: 'Live timetable fixture (highway coaches)',
    avgSpeedKmh: 58,
    co2PerKmKg: 0.042,
    async search({ from, to, date }: LegQuery): Promise<Leg[]> {
      const url = `${baseUrl}/demo/fixtures/bus?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&date=${encodeURIComponent(date)}`;
      let context;
      try {
        const browser = await getBrowser();
        context = await browser.newContext();
        const page = await context.newPage();
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 5000 });
        await page.waitForSelector('table#trips tbody tr', { timeout: 3000 });

        const rows = await page.$$eval('table#trips tbody tr', (trs) =>
          trs.map((tr) => ({
            depart: Number(tr.getAttribute('data-depart')),
            duration: Number(tr.getAttribute('data-duration')),
            price: Number(tr.getAttribute('data-price')),
            co2: Number(tr.getAttribute('data-co2')),
          })),
        );
        const legs: Leg[] = rows
          .filter((r) => [r.depart, r.duration, r.price, r.co2].every(Number.isFinite))
          .map((r) => ({
            provider: 'ScrapeBus',
            mode: 'bus' as const,
            from,
            to,
            departMin: r.depart,
            durationMin: r.duration,
            priceInr: r.price,
            co2Kg: r.co2,
            source: 'scraped' as const,
          }));
        scrapedRecords.inc(legs.length);
        scrapeRuns.inc({ outcome: 'success' });
        return legs;
      } catch {
        // Fallback: fetch fixture HTML directly from /demo/fixtures/bus or render in-process if Chromium/loopback is unavailable
        try {
          let html = '';
          try {
            const res = await fetch(url);
            if (res.ok) html = await res.text();
          } catch {
            // Loopback server unavailable (e.g. serverless invocation)
          }
          if (!html) {
            html = renderBusFixtureHtml(from, to, date);
          }
          const legs = parseFixtureHtml(html, from, to);
          scrapedRecords.inc(legs.length);
          scrapeRuns.inc({ outcome: 'success' });
          return legs;
        } catch {
          scrapeRuns.inc({ outcome: 'failure' });
          return [];
        }
      } finally {
        await context?.close();
      }
    },
  };
}
