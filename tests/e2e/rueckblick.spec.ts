import { expect, test, type Page } from '@playwright/test';
import {
  ANALYSE_FIXTURE,
  FIXTURE_JETZT,
  GESTERN_FIXTURE,
  IST_FIXTURE,
  mockeIstWetter,
  mockeVorhersage,
} from './hilfen';

/** Berlin als letzter Standort; „gestern“ ist der 11.12.2026 (Fixture). */
async function vorbereiten(page: Page) {
  await page.clock.setFixedTime(FIXTURE_JETZT);
  await page.addInitScript(() => {
    localStorage.setItem(
      'meinwetter.standort.letzter',
      JSON.stringify({
        breite: 52.52,
        laenge: 13.405,
        name: 'Berlin',
        region: 'Berlin',
        land: 'Deutschland',
        quelle: 'suche',
      }),
    );
  });
  await mockeVorhersage(page);
}

/** Zählt Anfragen an die Previous Runs API (nach den Standard-Mocks registriert, hat Vorrang). */
async function vorhersageUrls(page: Page, body = GESTERN_FIXTURE) {
  const urls: string[] = [];
  await page.route('https://previous-runs-api.open-meteo.com/**', async (route) => {
    urls.push(route.request().url());
    await route.fulfill({ contentType: 'application/json', body });
  });
  return urls;
}

const rueckblick = (page: Page) => page.getByRole('region', { name: 'Rückblick' });

test('TC-10.7/TC-18.2: Direktaufruf /rueckblick lädt gestern, nur 2 Tage, 24 h Vorlauf', async ({
  page,
}) => {
  await vorbereiten(page);
  const urls = await vorhersageUrls(page);
  await page.goto('/rueckblick');
  const bereich = rueckblick(page);
  await expect(bereich.getByTestId('gestern-stunde')).toHaveCount(24);
  await expect(bereich.getByRole('combobox', { name: 'Tag' })).toHaveValue('2026-12-11');
  await expect(bereich.getByRole('combobox', { name: 'Vorlauf' })).toHaveCount(0);
  await expect(bereich.getByRole('combobox', { name: 'Tag' }).locator('option')).toHaveText([
    'Gestern',
    'Vorgestern',
  ]);
  await expect(page.getByRole('link', { name: 'Rückblick' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  expect(urls[0]).toContain('start_date=2026-12-11&end_date=2026-12-11');
  expect(urls[0]).toContain('temperature_2m_previous_day1');
});

test('TC-10.1: Daten wie TC-09.1 → MAE „1,0 °C“, Bias „+0,3 °C“', async ({ page }) => {
  await vorbereiten(page);
  const v = JSON.parse(GESTERN_FIXTURE) as { hourly: Record<string, Array<number | null>> };
  v.hourly.temperature_2m_previous_day1 = v.hourly.temperature_2m_previous_day1!.map((_, i) =>
    i < 3 ? [10, 12, 14][i]! : null,
  );
  await vorhersageUrls(page, JSON.stringify(v));
  const ist = JSON.parse(IST_FIXTURE) as { weather: Array<Record<string, unknown>> };
  ist.weather = ist.weather.map((w, i) => (i < 3 ? { ...w, temperature: [11, 12, 12][i] } : w));
  await mockeIstWetter(page, [], JSON.stringify(ist));
  await page.goto('/rueckblick');
  const karte = rueckblick(page).getByTestId('kennzahlen');
  await expect(karte.getByTestId('mae')).toHaveText('1,0 °C');
  await expect(karte.getByTestId('bias')).toHaveText('+0,3 °C');
  await expect(karte.getByTestId('max-abweichung')).toHaveText('+2,0 °C um 02:00');
  await expect(karte.getByTestId('klartext')).toContainText(
    'Gestern wurde es im Mittel 0,3 °C zu warm',
  );
  await expect(karte.getByTestId('ampel')).toContainText('mittel');
});

test('TC-10.2: Tageszusammenfassung ohne neuen Request', async ({ page }) => {
  await vorbereiten(page);
  const urls = await vorhersageUrls(page);
  await page.goto('/rueckblick');
  await expect(page.getByTestId('gestern-stunde')).toHaveCount(24);
  const anzahl = urls.length;
  await page.getByRole('button', { name: 'Tageszusammenfassung' }).click();
  const tabelle = page.getByTestId('tages-tabelle');
  await expect(tabelle).toContainText('Höchsttemperatur');
  await expect(tabelle).toContainText('Tiefsttemperatur');
  await expect(tabelle).toContainText('Niederschlag (Summe)');
  await expect(page.getByRole('button', { name: 'Tageszusammenfassung' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: 'Stündlich' }).click();
  await expect(page.getByTestId('gestern-stunde')).toHaveCount(24);
  expect(urls.length).toBe(anzahl);
});

test('TC-10.3/TC-18.3: Datum auf vorgestern lädt neu', async ({ page }) => {
  await vorbereiten(page);
  const urls = await vorhersageUrls(page);
  const ist: string[] = [];
  await mockeIstWetter(page, ist);
  await page.goto('/rueckblick');
  await expect(page.getByTestId('gestern-stunde')).toHaveCount(24);
  await rueckblick(page).getByRole('combobox', { name: 'Tag' }).selectOption('2026-12-10');
  await expect.poll(() => urls.at(-1)).toContain('start_date=2026-12-10');
  await expect.poll(() => ist.at(-1)).toContain('date=2026-12-10');
  // TC-18.3: auch vorgestern mit 24 h Vorlauf
  expect(urls.at(-1)).toContain('temperature_2m_previous_day1');
});

test('TC-10.5: Ist-Daten 20/24 → Hinweis „unvollständig“', async ({ page }) => {
  await vorbereiten(page);
  const ist = JSON.parse(IST_FIXTURE) as { weather: Array<Record<string, unknown>> };
  ist.weather = ist.weather.map((w, i) => (i < 4 ? { ...w, temperature: null } : w));
  await mockeIstWetter(page, [], JSON.stringify(ist));
  await page.goto('/rueckblick');
  await expect(rueckblick(page).getByTestId('ist-unvollstaendig')).toHaveText(
    /unvollständig \(20\/24\)/,
  );
  await expect(rueckblick(page).getByTestId('ist-quelle')).toContainText('DWD-Station');
});

test('Ist-Wetter: Bright Sky fällt aus → Modellanalyse mit Hinweis', async ({ page }) => {
  await vorbereiten(page);
  await page.route('https://api.brightsky.dev/**', (route) =>
    route.fulfill({ status: 503, contentType: 'application/json', body: '{}' }),
  );
  await page.route('https://historical-forecast-api.open-meteo.com/**', (route) =>
    route.fulfill({ contentType: 'application/json', body: ANALYSE_FIXTURE }),
  );
  await page.goto('/rueckblick');
  const hinweise = rueckblick(page).getByTestId('ist-hinweise');
  await expect(hinweise).toContainText('Messdaten nicht verfügbar', { timeout: 20_000 });
  await expect(hinweise).toContainText('keine Messung');
});

test('TC-10.6: bei 360×740 kein horizontaler Überlauf, Tabelle scrollt im Container', async ({
  page,
}) => {
  await vorbereiten(page);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/rueckblick');
  await expect(page.getByTestId('gestern-stunde')).toHaveCount(24);
  for (const ansicht of ['Stündlich', 'Tageszusammenfassung']) {
    await page.getByRole('button', { name: ansicht }).click();
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(360);
  }
});

test('Navigation zwischen Vorhersage und Rückblick, Zurück-Taste', async ({ page }) => {
  await vorbereiten(page);
  await page.goto('/');
  await expect(page.getByTestId('tag')).toHaveCount(7);
  await page.getByRole('link', { name: 'Rückblick' }).click();
  await expect(page).toHaveURL(/\/rueckblick$/);
  await expect(page.getByTestId('kennzahlen')).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId('tag')).toHaveCount(7);
});

test('TC-34.2: Tagesband im Rückblick zeigt den Wochentag über die ganze Zeitachse', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await vorbereiten(page);
  await page.goto('/rueckblick');
  const bereich = rueckblick(page);
  await expect(bereich.getByTestId('gestern-stunde')).toHaveCount(24);
  const abschnitt = bereich.getByTestId('tagesabschnitt');
  await expect(abschnitt).toHaveText(['Freitag']);
  const diagramm = bereich.getByTestId('wert-diagramm');
  // MW-37: Die Breite wird per ResizeObserver gemessen (Start 480 px). WebKit meldet sie
  // manchmal erst nach dem ersten Zeichnen, deshalb warten, bis Band und Grafik passen.
  await expect
    .poll(async () => {
      const b = (await abschnitt.boundingBox())!;
      const s = (await diagramm.boundingBox())!;
      return b.width > s.width - 2 * 46 - 10;
    })
    .toBe(true);
  const band = (await abschnitt.boundingBox())!;
  const svg = (await diagramm.boundingBox())!;
  // Innerhalb der Zeitachse: rechts von der linken Achse (46 px), links von der rechten.
  expect(band.x).toBeGreaterThanOrEqual(svg.x + 46 - 1);
  expect(band.x + band.width).toBeLessThanOrEqual(svg.x + svg.width - 46 + 1);
  expect(band.width).toBeGreaterThan(svg.width - 2 * 46 - 10);
});
