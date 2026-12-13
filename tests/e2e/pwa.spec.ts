import { expect, test } from '@playwright/test';
import { FIXTURE_JETZT, mockeVorhersage } from './hilfen';

test('TC-13.1: Manifest und Icons sind abrufbar, Pflichtfelder vorhanden', async ({
  page,
  request,
}) => {
  await page.goto('/');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBeTruthy();
  const antwort = await request.get(href!);
  expect(antwort.status()).toBe(200);
  const m = (await antwort.json()) as Record<string, unknown> & {
    icons: Array<{ src: string; sizes: string; purpose?: string }>;
  };
  expect(m.name).toBe('MeinWetter');
  expect(m.short_name).toBe('MeinWetter');
  expect(m.display).toBe('standalone');
  expect(m.start_url).toBe('/');
  expect(m.theme_color).toBe('#1f6fd1');
  expect(m.icons.map((i) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
  const touch = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
  for (const src of [...m.icons.map((i) => i.src), touch!]) {
    const r = await request.get(src);
    expect(r.status(), src).toBe(200);
    expect(r.headers()['content-type']).toContain('image/png');
  }
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
    'content',
    /viewport-fit=cover/,
  );
});

test('TC-13.2: einmal laden, offline neu laden → App, letzte Vorhersage und „Stand“', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName === 'webkit', 'Service Worker in Playwright-WebKit nicht verfügbar');
  await page.clock.setFixedTime(FIXTURE_JETZT);
  await page.addInitScript(() => {
    localStorage.setItem(
      'meinwetter.standort.letzter',
      JSON.stringify({
        breite: 52.52,
        laenge: 13.405,
        name: 'Berlin',
        region: null,
        land: null,
        quelle: 'suche',
      }),
    );
  });
  await mockeVorhersage(page);
  await page.goto('/');
  await expect(page.getByTestId('tag')).toHaveCount(7);
  // Warten, bis der Service Worker die App-Shell vorhält und die Seite kontrolliert.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'MeinWetter', level: 1 })).toBeVisible();
  await expect(page.getByTestId('offline-hinweis')).toContainText('Stand: 12.12., 15:30 Uhr');
  await expect(page.getByTestId('tag')).toHaveCount(7);
  await context.setOffline(false);
});
