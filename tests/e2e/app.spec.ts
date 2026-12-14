import { expect, test } from '@playwright/test';
import { formatNumber } from '../../src/core/format';
import { parsePreviousRuns } from '../../src/core/openmeteo';
import { parseBrightSky } from '../../src/core/brightsky';
import { hourlyDeviation, metrics } from '../../src/core/vergleich';
import { fixture } from '../helpers/fixtures';
import { BERLIN, json, mockApis, NOW, withLocation } from './mocks';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
});

test.describe('Ort wählen (MW-03)', () => {
  test('ohne Standort startet die App in der Ortswahl', async ({ page }) => {
    await mockApis(page);
    await page.goto('./');
    await expect(page.getByRole('heading', { name: 'Willkommen' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Meinen Standort verwenden' })).toBeVisible();
  });

  test('TC-03.1 GPS erlaubt → Standort gesetzt, Vorhersage sichtbar', async ({ page, context }) => {
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 52.52, longitude: 13.405 });
    await mockApis(page);
    await page.goto('./');
    await page.getByRole('button', { name: 'Meinen Standort verwenden' }).click();
    await expect(page.getByRole('region', { name: 'Aktuelles Wetter' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Mein Standort/ })).toBeVisible();
    await page.getByRole('link', { name: 'Ort' }).click();
    await expect(page.getByTestId('coords')).toHaveText('52,5200, 13,4050');
  });

  test('TC-03.2 GPS verweigert → Meldung, Suchfeld fokussiert', async ({ page }) => {
    await page.addInitScript(() => {
      navigator.geolocation.getCurrentPosition = (_ok, fail) =>
        fail?.({ code: 1, PERMISSION_DENIED: 1, message: 'denied' } as GeolocationPositionError);
    });
    await mockApis(page);
    await page.goto('./');
    await page.getByRole('button', { name: 'Meinen Standort verwenden' }).click();
    await expect(page.getByRole('alert')).toContainText('Standortzugriff wurde nicht erlaubt');
    await expect(page.getByRole('searchbox', { name: 'Ort suchen' })).toBeFocused();
  });

  test('TC-03.3 Ortssuche „Münch“ → München auswählen', async ({ page }) => {
    const log = await mockApis(page);
    await page.goto('./');
    await page.getByRole('searchbox', { name: 'Ort suchen' }).fill('Münch');
    const result = page.getByRole('button', { name: /München\s*Bayern, Deutschland/ });
    await expect(result).toBeVisible();
    await result.click();
    await expect(page.getByRole('button', { name: /Ort: München/ })).toBeVisible();
    expect(log.urls.some((u) => u.includes('geocoding-api'))).toBe(true);
  });

  test('TC-03.4 ungültige Koordinaten → Fehlermeldung, kein API-Aufruf', async ({ page }) => {
    const log = await mockApis(page);
    await page.goto('./');
    await page.getByText('Koordinaten eingeben').click();
    await page.getByRole('textbox', { name: 'Breite' }).fill('91');
    await page.getByRole('textbox', { name: 'Länge' }).fill('13');
    await page.getByRole('button', { name: 'Übernehmen' }).click();
    await expect(page.getByRole('alert')).toHaveText('Breite muss zwischen -90 und 90 liegen.');
    expect(log.urls).toHaveLength(0);
  });

  test('TC-03.5 gewählter Ort bleibt nach Neuladen erhalten', async ({ page }) => {
    await mockApis(page);
    await page.goto('./');
    await page.getByRole('searchbox', { name: 'Ort suchen' }).fill('Münch');
    await page.getByRole('button', { name: /München\s*Bayern/ }).click();
    await page.reload();
    await expect(page.getByRole('button', { name: /Ort: München/ })).toBeVisible();
  });

  test('TC-03.6 elfter Favorit → Hinweis auf Limit', async ({ page }) => {
    const favs = Array.from({ length: 10 }, (_, i) => ({
      latitude: 50 + i,
      longitude: 10,
      name: `Ort ${i}`,
    }));
    await withLocation(page, BERLIN, { 'mw.favorites': favs });
    await mockApis(page);
    await page.goto('./#ort');
    await page.getByRole('button', { name: 'Aktuellen Ort merken' }).click();
    await expect(page.getByText('Höchstens 10 Favoriten')).toBeVisible();
    await expect(page.locator('.favs li')).toHaveCount(10);
  });
});

test.describe('Vorhersage (MW-05, MW-06)', () => {
  test('TC-05.1/05.6 48 Stunden, 7 Tage, Quellenangabe', async ({ page }) => {
    await withLocation(page);
    await mockApis(page);
    await page.goto('./');
    await expect(page.locator('.hour')).toHaveCount(48);
    await expect(page.locator('.day')).toHaveCount(7);
    await expect(page.locator('.hour').first()).toContainText('20:00');
    await expect(page.locator('.day').first()).toContainText('Heute');
    await expect(page.getByText('Open-Meteo.com')).toBeVisible();
    await expect(page.getByText(/Modell: Automatisch/)).toBeVisible();
    await expect(page.locator('.hero-temp')).toHaveText('1°');
    await expect(page.locator('.hero-text')).toHaveText('Leichter Regen');
  });

  test('TC-05.4 Ladeanzeige, solange die API antwortet', async ({ page }) => {
    await withLocation(page);
    let release = () => {};
    const gate = new Promise<void>((r) => (release = r));
    await mockApis(page, {
      'api.open-meteo.com': async (r) => {
        await gate;
        await json(r, fixture('openmeteo-forecast-berlin.json'));
      },
    });
    await page.goto('./');
    await expect(
      page.getByRole('status').filter({ hasText: 'Vorhersage wird geladen' }),
    ).toBeVisible();
    release();
    await expect(page.locator('.hour')).toHaveCount(48);
  });

  test('TC-05.5 Fehler → Meldung und „Erneut versuchen“ lädt neu', async ({ page }) => {
    await withLocation(page);
    let fail = true;
    await mockApis(page, {
      'api.open-meteo.com': (r) =>
        fail
          ? json(r, { error: true, reason: 'Serverfehler' }, 500)
          : json(r, fixture('openmeteo-forecast-berlin.json')),
    });
    await page.goto('./');
    await expect(page.getByRole('alert')).toContainText('Serverfehler');
    fail = false;
    await page.getByRole('button', { name: 'Erneut versuchen' }).click();
    await expect(page.locator('.hour')).toHaveCount(48);
  });

  test('offline: letzte Vorhersage mit „Stand“ statt Fehler', async ({ page }) => {
    await withLocation(page);
    let offline = false;
    await mockApis(page, {
      'api.open-meteo.com': (r) =>
        offline
          ? r.abort('internetdisconnected')
          : json(r, fixture('openmeteo-forecast-berlin.json')),
    });
    await page.goto('./');
    await expect(page.locator('.hour')).toHaveCount(48);
    offline = true;
    await page.reload();
    await expect(
      page.getByText(/Offline – angezeigt wird die zuletzt geladene Vorhersage/),
    ).toBeVisible();
    await expect(page.locator('.hour')).toHaveCount(48);
  });

  test('TC-06.1/06.5 Modellwahl wird übertragen und gespeichert', async ({ page }) => {
    await withLocation(page);
    const log = await mockApis(page);
    await page.goto('./#ort');
    await page.getByRole('combobox', { name: 'Wettermodell' }).selectOption('icon_d2');
    await page.getByRole('link', { name: 'Vorhersage' }).click();
    await expect(page.getByText(/Modell: DWD ICON-D2/)).toBeVisible();
    expect(log.urls.some((u) => u.includes('models=icon_d2'))).toBe(true);
    await page.reload();
    await expect(page.getByText(/Modell: DWD ICON-D2/)).toBeVisible();
  });
});

test.describe('Rückblick (MW-10)', () => {
  const fc = parsePreviousRuns(fixture('openmeteo-previous-runs-berlin.json'), 1);
  const obs = parseBrightSky(fixture('brightsky-weather-berlin.json'), '2026-12-13')!;
  const m = metrics(hourlyDeviation(fc.series.temperature, obs.series.temperature))!;

  test('TC-10.1/10.7 Kennzahlen für gestern, Direktaufruf #rueckblick', async ({ page }) => {
    await withLocation(page);
    const log = await mockApis(page);
    await page.goto('./#rueckblick');
    await expect(page.getByRole('combobox', { name: 'Tag' })).toHaveValue('2026-12-13');
    await expect(page.getByTestId('mae')).toHaveText(`${formatNumber(m.mae)} °C`);
    await expect(page.locator('.verdict-text')).toContainText(/^Gestern /);
    await expect(page.getByText('Messstation Berlin-Friedrichshain/Spree')).toBeVisible();
    await expect(page.locator('table[aria-label="Stündlicher Vergleich"] tbody tr')).toHaveCount(
      24,
    );
    expect(
      log.urls.some(
        (u) => u.includes('temperature_2m_previous_day1') && u.includes('start_date=2026-12-13'),
      ),
    ).toBe(true);
  });

  test('TC-10.2 Tageszusammenfassung ohne neuen Request', async ({ page }) => {
    await withLocation(page);
    const log = await mockApis(page);
    await page.goto('./#rueckblick');
    await expect(page.getByTestId('mae')).toBeVisible();
    const before = log.urls.length;
    await page.getByRole('radio', { name: 'Tageswerte' }).click();
    const table = page.getByRole('table', { name: 'Tageszusammenfassung' });
    await expect(table).toContainText('Höchsttemperatur');
    await expect(table).toContainText('Niederschlag');
    expect(log.urls.length).toBe(before);
  });

  test('TC-10.3 anderer Tag und Vorlauf laden neu', async ({ page }) => {
    await withLocation(page);
    const log = await mockApis(page);
    await page.goto('./#rueckblick');
    await expect(page.getByTestId('mae')).toBeVisible();
    await page.getByRole('combobox', { name: 'Tag' }).selectOption('2026-12-12');
    await expect.poll(() => log.urls.some((u) => u.includes('start_date=2026-12-12'))).toBe(true);
    await page.getByRole('radio', { name: '2 Tage' }).click();
    await expect.poll(() => log.urls.some((u) => u.includes('previous_day2'))).toBe(true);
  });

  test('Niederschlag und Wind umschalten', async ({ page }) => {
    await withLocation(page);
    await mockApis(page);
    await page.goto('./#rueckblick');
    await page.getByRole('radio', { name: 'Niederschlag' }).click();
    await expect(page.locator('.verdict-text')).toContainText('mm vorhergesagt');
    await expect(page.getByText('Nass/trocken richtig')).toBeVisible();
    await page.getByRole('radio', { name: 'Wind' }).click();
    await expect(page.getByTestId('mae')).toContainText('km/h');
  });

  test('TC-06.2 Modell ohne Werte für den Vorlauf → Hinweis statt Zahlen', async ({ page }) => {
    await withLocation(page, BERLIN, { 'mw.settings': { model: 'icon_d2', obsMode: 'auto' } });
    const empty = fixture<{ hourly: Record<string, unknown[]> }>(
      'openmeteo-previous-runs-berlin.json',
    );
    for (const k of Object.keys(empty.hourly)) {
      if (k !== 'time') empty.hourly[k] = empty.hourly[k]!.map(() => null);
    }
    await mockApis(page, { 'previous-runs-api.open-meteo.com': (r) => json(r, empty) });
    await page.goto('./#rueckblick');
    await expect(page.getByText(/rechnet nicht so weit voraus/)).toBeVisible();
    await expect(page.locator('.verdict-head')).toContainText('Keine Daten');
  });

  test('TC-10.5 Ist-Daten 20/24 → Hinweis „unvollständig“', async ({ page }) => {
    await withLocation(page);
    const bs = fixture<{ weather: { temperature: number | null }[] }>(
      'brightsky-weather-berlin.json',
    );
    for (const i of [3, 4, 5, 6]) bs.weather[i]!.temperature = null;
    await mockApis(page, { 'api.brightsky.dev': (r) => json(r, bs) });
    await page.goto('./#rueckblick');
    await expect(
      page.getByText('Ist-Werte unvollständig: 20 von 24 Stunden vorhanden.'),
    ).toBeVisible();
  });

  test('Station fehlt → Modellanalyse mit Hinweis', async ({ page }) => {
    await withLocation(page);
    await mockApis(page, { 'api.brightsky.dev': (r) => json(r, {}, 503) });
    await page.goto('./#rueckblick');
    await expect(page.getByText(/Messdaten sind gerade nicht verfügbar/)).toBeVisible();
    await expect(page.getByText(/Modellanalyse von Open-Meteo/).first()).toBeVisible();
  });
});

test.describe('Darstellung auf dem Handy (360 px)', () => {
  test.use({ viewport: { width: 360, height: 740 } });
  for (const hash of ['#vorhersage', '#rueckblick', '#ort']) {
    test(`TC-05.3/10.6 kein horizontales Scrollen: ${hash}`, async ({ page }) => {
      await withLocation(page);
      await mockApis(page);
      await page.goto(`./${hash}`);
      await expect(page.locator('main.content > *').first()).toBeVisible();
      await page.waitForTimeout(300);
      const sw = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(sw).toBeLessThanOrEqual(360);
    });
  }
});

test.describe('PWA (MW-13)', () => {
  test.use({ serviceWorkers: 'allow' });
  test('TC-13.1 Manifest und Symbole erreichbar', async ({ request }) => {
    const res = await request.get('./manifest.webmanifest');
    expect(res.ok()).toBe(true);
    const manifest = await res.json();
    expect(manifest).toMatchObject({ name: 'MeinWetter', display: 'standalone', lang: 'de' });
    for (const icon of [
      ...manifest.icons.map((i: { src: string }) => i.src),
      'icons/apple-touch-icon.png',
    ]) {
      expect((await request.get(`./${icon}`)).ok(), icon).toBe(true);
    }
  });

  test('TC-13.2 App-Hülle lädt offline über den Service Worker', async ({
    page,
    context,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'Service-Worker-Offlinetest nur in Chromium zuverlässig');
    await withLocation(page);
    let offline = false;
    await mockApis(page, {
      'api.open-meteo.com': (r) =>
        offline
          ? r.abort('internetdisconnected')
          : json(r, fixture('openmeteo-forecast-berlin.json')),
    });
    await page.goto('./');
    await expect(page.locator('.hour')).toHaveCount(48);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload(); // jetzt kontrolliert der Service Worker die Seite
    await expect(page.locator('.hour')).toHaveCount(48);
    offline = true;
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'MeinWetter' })).toBeVisible();
    await expect(
      page.getByText(/Offline – angezeigt wird die zuletzt geladene Vorhersage/),
    ).toBeVisible();
  });
});
