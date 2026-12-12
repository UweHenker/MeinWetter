import { expect, test, type Page } from '@playwright/test';
import { mockeVorhersage } from './hilfen';

// Nach der Standortwahl lädt die Vorhersage; sie wird hier immer gemockt.
test.beforeEach(async ({ page }) => {
  await mockeVorhersage(page);
});

/** Ortssuche wird gemockt; echte Wetter-Hosts werden in E2E-Tests nie aufgerufen. */
async function mockeGeocoding(page: Page) {
  await page.route('https://geocoding-api.open-meteo.com/**', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        results: [
          {
            id: 2867714,
            name: 'München',
            latitude: 48.13743,
            longitude: 11.57549,
            country: 'Deutschland',
            admin1: 'Bayern',
          },
        ],
      }),
    }),
  );
}

const aktiverStandort = (page: Page) => page.getByTestId('aktiver-standort');
const standortBereich = (page: Page) => page.getByRole('region', { name: 'Standort' });

test('TC-03.1: „Mein Standort“ zeigt die GPS-Koordinaten', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 52.52, longitude: 13.405 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Mein Standort' }).click();
  await expect(aktiverStandort(page)).toHaveText('52,5200, 13,4050');
});

test('TC-03.2: Berechtigung verweigert → Meldung, Suchfeld fokussiert', async ({ page }) => {
  // Verweigerung deterministisch nachstellen, unabhängig vom Browser-Verhalten ohne Freigabe.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (_ok: unknown, err: (e: { code: number }) => void) =>
          setTimeout(() => err({ code: 1 }), 10),
      },
    });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Mein Standort' }).click();
  await expect(standortBereich(page).getByRole('alert')).toContainText('verweigert');
  await expect(page.getByLabel('Ort suchen')).toBeFocused();
});

test('TC-03.3: Suche „Münch“ zeigt „München, Bayern, Deutschland“', async ({ page }) => {
  await mockeGeocoding(page);
  await page.goto('/');
  await page.getByLabel('Ort suchen').fill('Münch');
  const treffer = page.getByRole('button', { name: 'München, Bayern, Deutschland' });
  await expect(treffer).toBeVisible();
  await treffer.click();
  await expect(aktiverStandort(page)).toContainText('München, Bayern, Deutschland');
  await expect(aktiverStandort(page)).toContainText('48,1374, 11,5755');
});

test('TC-03.4 (UI): ungültige Koordinaten zeigen Fehler ohne API-Aufruf', async ({ page }) => {
  const anfragen: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith('http://localhost')) anfragen.push(r.url());
  });
  await page.goto('/');
  await page.getByText('Koordinaten eingeben').click();
  await page.getByLabel('Breite').fill('90.0001');
  await page.getByLabel('Länge').fill('abc');
  await page.getByRole('button', { name: 'Übernehmen' }).click();
  await expect(page.getByRole('alert')).toContainText('Breite muss zwischen');
  await expect(page.getByRole('alert')).toContainText('Länge: bitte eine Zahl eingeben.');
  expect(anfragen).toEqual([]);
});

test('TC-03.5: gewählter Standort bleibt nach Neuladen aktiv', async ({ page }) => {
  await mockeGeocoding(page);
  await page.goto('/');
  await page.getByLabel('Ort suchen').fill('Münch');
  await page.getByRole('button', { name: 'München, Bayern, Deutschland' }).click();
  await page.reload();
  await expect(aktiverStandort(page)).toContainText('München, Bayern, Deutschland');
});

test('TC-03.6: 11. Favorit → Hinweis, Liste bleibt bei 10', async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('meinwetter.standort.favoriten')) return;
    const favoriten = Array.from({ length: 10 }, (_, i) => ({
      breite: 50 + i,
      laenge: 10,
      name: `Ort ${i + 1}`,
      region: null,
      land: null,
      quelle: 'suche',
    }));
    localStorage.setItem('meinwetter.standort.favoriten', JSON.stringify(favoriten));
  });
  await page.goto('/');
  await page.getByText('Koordinaten eingeben').click();
  await page.getByLabel('Breite').fill('48,2');
  await page.getByLabel('Länge').fill('16,37');
  await page.getByRole('button', { name: 'Übernehmen' }).click();
  await page.getByRole('button', { name: 'Als Favorit speichern' }).click();
  await expect(standortBereich(page).getByRole('status')).toContainText('höchstens 10 Favoriten');
  await expect(page.getByRole('list', { name: 'Favoriten' }).getByRole('listitem')).toHaveCount(10);
});

test('Standortbereich hat bei 360 px keinen horizontalen Überlauf', async ({ page }) => {
  await mockeGeocoding(page);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await page.getByLabel('Ort suchen').fill('Münch');
  await expect(page.getByRole('button', { name: 'München, Bayern, Deutschland' })).toBeVisible();
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(360);
});
