import type { BrowserContext, Page, Route } from '@playwright/test';
import { fixture } from '../helpers/fixtures';

export const NOW = new Date('2026-12-14T19:30:00Z'); // 20:30 Uhr in Berlin, passend zu den Fixtures
export const BERLIN = {
  latitude: 52.52,
  longitude: 13.405,
  name: 'Berlin',
  region: 'Land Berlin',
  country: 'Deutschland',
  timezone: 'Europe/Berlin',
};

const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

export interface ApiLog {
  urls: string[];
}

/** Fängt alle Wetter-APIs ab und antwortet mit den aufgezeichneten Fixtures. */
export async function mockApis(
  target: Page | BrowserContext,
  overrides: Partial<Record<string, (route: Route) => Promise<void>>> = {},
): Promise<ApiLog> {
  const log: ApiLog = { urls: [] };
  const handlers: Record<string, (route: Route) => Promise<void>> = {
    'api.open-meteo.com': (r) => json(r, fixture('openmeteo-forecast-berlin.json')),
    'previous-runs-api.open-meteo.com': (r) =>
      json(r, fixture('openmeteo-previous-runs-berlin.json')),
    'historical-forecast-api.open-meteo.com': (r) =>
      json(r, fixture('openmeteo-historical-berlin.json')),
    'geocoding-api.open-meteo.com': (r) => json(r, fixture('openmeteo-geocoding-muench.json')),
    'api.brightsky.dev': (r) => json(r, fixture('brightsky-weather-berlin.json')),
    ...overrides,
  };
  for (const [host, handler] of Object.entries(handlers)) {
    await target.route(`https://${host}/**`, (route) => {
      log.urls.push(route.request().url());
      return handler!(route);
    });
  }
  return log;
}

/** Setzt einen gespeicherten Standort, bevor die App startet. */
export async function withLocation(
  page: Page,
  loc: object = BERLIN,
  extra: Record<string, unknown> = {},
) {
  await page.addInitScript(
    ([l, e]) => {
      localStorage.setItem('mw.location', JSON.stringify(l));
      for (const [k, v] of Object.entries(e)) localStorage.setItem(k, JSON.stringify(v));
    },
    [loc, extra] as const,
  );
}

export { json };
