import { expect, test, type Page } from '@playwright/test';
import {
  FIXTURE_JETZT,
  mockeVorhersage,
  mockeVorhersageVonGestern,
  VORHERSAGE_FIXTURE,
} from './hilfen';

/** Berlin als zuletzt gewählter Standort, Uhr passend zur Fixture. */
async function vorbereiten(page: Page) {
  await page.clock.setFixedTime(FIXTURE_JETZT);
  await mockeVorhersageVonGestern(page);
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
}

const vorhersage = (page: Page) => page.getByRole('region', { name: 'Vorhersage', exact: true });

test('TC-05.1: Fixture → 48 Stundenkacheln, 7 Tageszeilen', async ({ page }) => {
  await vorbereiten(page);
  await mockeVorhersage(page);
  await page.goto('/');
  await expect(page.getByTestId('stunde')).toHaveCount(48);
  await expect(page.getByTestId('tag')).toHaveCount(7);
  await expect(page.getByTestId('stunde').first()).toContainText('15:00');
  await expect(page.getByTestId('jetzt')).toContainText('°C');
});

test('TC-05.3: bei 360×740 kein horizontaler Überlauf', async ({ page }) => {
  await vorbereiten(page);
  await mockeVorhersage(page);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await expect(page.getByTestId('tag')).toHaveCount(7);
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(360);
});

test('TC-05.4: Antwort nach 3 s → Ladeindikator sichtbar', async ({ page }) => {
  await vorbereiten(page);
  await mockeVorhersage(page, 3000);
  await page.goto('/');
  await expect(vorhersage(page).getByRole('status')).toContainText('Vorhersage wird geladen');
  await expect(page.getByTestId('stunde')).toHaveCount(48, { timeout: 10_000 });
  await expect(vorhersage(page).getByRole('status')).toHaveCount(0);
});

test('TC-05.5: API-Fehler, dann „Erneut versuchen“ → Daten sichtbar', async ({ page }) => {
  await vorbereiten(page);
  let aufrufe = 0;
  await page.route('https://api.open-meteo.com/**', (route) => {
    aufrufe++;
    return aufrufe === 1
      ? route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ error: true, reason: 'Testfehler' }),
        })
      : route.fulfill({ contentType: 'application/json', body: VORHERSAGE_FIXTURE });
  });
  await page.goto('/');
  await expect(vorhersage(page).getByRole('alert')).toContainText('Testfehler');
  await page.getByRole('button', { name: 'Erneut versuchen' }).click();
  await expect(page.getByTestId('stunde')).toHaveCount(48);
  await expect(vorhersage(page).getByRole('alert')).toHaveCount(0);
});

test('TC-05.6: Attribution und Modellname im DOM', async ({ page }) => {
  await vorbereiten(page);
  await mockeVorhersage(page);
  await page.goto('/');
  await expect(vorhersage(page)).toContainText('Wetterdaten: Open-Meteo.com (CC BY 4.0)');
  await expect(page.getByTestId('modell')).toContainText('Best Match');
  await expect(vorhersage(page).getByRole('link', { name: 'Open-Meteo.com' })).toHaveAttribute(
    'href',
    'https://open-meteo.com/',
  );
});

test('TC-20.2: Balken im Diagramm stehen genau über der Kachel derselben Stunde, auch nach Scrollen', async ({
  page,
}) => {
  await vorbereiten(page);
  await mockeVorhersage(page);
  await page.goto('/');
  await expect(page.getByTestId('stunde')).toHaveCount(48);
  const bereich = page.getByTestId('stundenbereich');

  async function pruefe() {
    const paare = await page.evaluate(() => {
      const kacheln = [...document.querySelectorAll('[data-testid="stunde"]')];
      return [...document.querySelectorAll('[data-testid="balken"]')].map((b) => {
        const i = Number((b as SVGElement).dataset.stunde);
        const rb = b.getBoundingClientRect();
        const rk = kacheln[i]!.getBoundingClientRect();
        return {
          balken: rb.left + rb.width / 2,
          kachel: rk.left + rk.width / 2,
          mm: kacheln[i]!.querySelector('.nass')!.textContent,
        };
      });
    });
    expect(paare.length).toBeGreaterThan(0);
    for (const p of paare) {
      expect(Math.abs(p.balken - p.kachel)).toBeLessThan(1);
      expect(p.mm).not.toBe('0,0 mm');
    }
  }

  await pruefe();
  await bereich.evaluate((el) => (el.scrollLeft = 900));
  await pruefe();
});
