import { expect, test, type Page, type Route } from '@playwright/test';
import { FIXTURE_JETZT, mockeVorhersage } from './hilfen';

/** Synthetische Daten: Ist-Temperatur je Stunde, Modelle mit festem Versatz. */
const VERSATZ: Record<string, number> = {
  best_match: 0.5,
  icon_d2: 0.9,
  icon_eu: 1.2,
  ecmwf_ifs025: 1.4,
  gfs_seamless: -1.1,
  meteofrance_arome_france: 2,
};

function tage(von: string, bis: string): string[] {
  const out: string[] = [];
  for (let d = von; d <= bis;) {
    out.push(d);
    const [y, m, t] = d.split('-').map(Number) as [number, number, number];
    d = new Date(Date.UTC(y, m - 1, t + 1)).toISOString().slice(0, 10);
  }
  return out;
}
const ist = (h: number) => 3 + Math.sin(h / 4) * 3;
const stunden = (liste: string[]) =>
  liste.flatMap((d) =>
    Array.from({ length: 24 }, (_, h) => `${d}T${String(h).padStart(2, '0')}:00`),
  );

async function mockeGenauigkeit(page: Page, aufrufe: string[]) {
  await page.route('https://previous-runs-api.open-meteo.com/**', async (route: Route) => {
    const q = new URL(route.request().url()).searchParams;
    aufrufe.push(route.request().url());
    const time = stunden(tage(q.get('start_date')!, q.get('end_date')!));
    const hourly: Record<string, unknown[]> = { time };
    for (const m of (q.get('models') ?? 'best_match').split(',')) {
      hourly[`temperature_2m_previous_day1_${m}`] = time.map((_, i) => ist(i % 24) + VERSATZ[m]!);
      hourly[`precipitation_previous_day1_${m}`] = time.map(() => 0);
    }
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        latitude: 52.52,
        longitude: 13.4,
        utc_offset_seconds: 3600,
        timezone: 'Europe/Berlin',
        hourly,
      }),
    });
  });
  await page.route('https://api.brightsky.dev/**', async (route) => {
    const q = new URL(route.request().url()).searchParams;
    aufrufe.push(route.request().url());
    const liste = tage(q.get('date')!, q.get('last_date')!).slice(0, -1);
    const weather = liste.flatMap((d) =>
      Array.from({ length: 24 }, (_, h) => ({
        timestamp: `${d}T${String(h).padStart(2, '0')}:00:00+01:00`,
        source_id: 1,
        precipitation: 0,
        pressure_msl: null,
        sunshine: null,
        temperature: ist(h),
        wind_direction: null,
        wind_speed: null,
        cloud_cover: null,
        dew_point: null,
        relative_humidity: null,
        visibility: null,
        wind_gust_direction: null,
        wind_gust_speed: null,
        condition: null,
      })),
    );
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        weather,
        sources: [
          {
            id: 1,
            dwd_station_id: '00433',
            wmo_station_id: null,
            observation_type: 'historical',
            lat: 52.47,
            lon: 13.4,
            height: 48,
            station_name: 'Berlin-Tempelhof',
            first_record: '2020-01-01T00:00:00+00:00',
            last_record: '2026-12-13T00:00:00+00:00',
            distance: 5000,
          },
        ],
      }),
    });
  });
}

async function vorbereiten(page: Page, aufrufe: string[]) {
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
  await mockeGenauigkeit(page, aufrufe);
}

test('MW-12: Rangliste nach MAE, 30 Tage mit 2 Requests, zweites Öffnen aus dem Cache', async ({
  page,
}) => {
  const aufrufe: string[] = [];
  await vorbereiten(page, aufrufe);
  await page.goto('/genauigkeit');
  const rangliste = page.getByTestId('rangliste');
  await expect(page.getByTestId('rang')).toHaveCount(6);
  await expect(page.getByTestId('rang').first()).toContainText('Automatisch');
  await expect(page.getByTestId('rang').first()).toContainText('0,5');
  await expect(page.getByTestId('rang').nth(1)).toContainText('DWD ICON-D2');
  await expect(page.getByTestId('rang').nth(2)).toContainText('NOAA GFS');
  await expect(page.getByTestId('rang').nth(2)).toContainText('−1,1');
  await expect(rangliste).toContainText('7/168');
  await expect(page.getByTestId('verlauf')).toBeVisible();

  aufrufe.length = 0;
  await page.getByRole('combobox', { name: 'Zeitraum' }).selectOption('30');
  await expect(rangliste).toContainText('30/720');
  expect(aufrufe).toHaveLength(2);

  aufrufe.length = 0;
  await page.reload();
  await expect(page.getByTestId('rang')).toHaveCount(6);
  await page.getByRole('combobox', { name: 'Zeitraum' }).selectOption('30');
  await expect(rangliste).toContainText('30/720');
  expect(aufrufe).toEqual([]);
});

test('MW-12: bei 360 px kein horizontaler Überlauf', async ({ page }) => {
  await vorbereiten(page, []);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/genauigkeit');
  await expect(page.getByTestId('rang')).toHaveCount(6);
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(360);
});

test('TC-32.1: Genauigkeit und Info so breit wie Vorhersage (3 h) und Rückblick, nicht breiter', async ({
  page,
}) => {
  await vorbereiten(page, []);
  await page.setViewportSize({ width: 1920, height: 1000 });
  await page.goto('/genauigkeit');
  await expect(page.getByTestId('rang')).toHaveCount(6);
  const g = (await page.locator('.card.genauigkeit').boundingBox())!;
  // 69,75rem = Vorhersage-Panel bei 16 Spalten (MW-31).
  expect(Math.abs(g.width - 1116)).toBeLessThan(1);
  await page.screenshot({ path: 'test-results/tc-32-genauigkeit.png', fullPage: true });
  await page.goto('/info');
  const i = (await page.locator('.card.info').boundingBox())!;
  expect(Math.abs(i.width - 1116)).toBeLessThan(1);
  await page.screenshot({ path: 'test-results/tc-32-info.png', fullPage: true });
});
