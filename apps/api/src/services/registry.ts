import { config } from '../config.ts';
import { makeScrapedBusProvider } from '../scrape/playwright.ts';
import { makeSimulatedProviders, type Provider } from './providers.ts';

let cachedProviders: Provider[] | null = null;

export async function getProviders(): Promise<Provider[]> {
  if (cachedProviders) return cachedProviders;
  const list = makeSimulatedProviders();
  if (config.enableScraper) {
    list.push(makeScrapedBusProvider());
  }
  cachedProviders = list;
  return list;
}
