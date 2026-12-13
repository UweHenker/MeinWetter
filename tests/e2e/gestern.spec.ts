import { expect, test, type Page } from '@playwright/test';
import { FIXTURE_JETZT, mockeVorhersage, mockeVorhersageVonGestern } from './hilfen';

/** Berlin als letzter Standort; „gestern“ ist der 11.12.2026 (Fixture). */
async function vorbereiten(page: Page, urls: string[]) {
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
  await mockeVorhersageVonGestern(page, urls);
}

const gestern = (page: Page) => page.getByRole('region', { name: 'Vorhersage von gestern' });

test('Vorhersage von gestern: 24 Stunden, Vorlauf wählbar, Hilfe sichtbar', async ({ page }) => {
  const urls: string[] = [];
  await vorbereiten(page, urls);
  await page.goto('/');
  const bereich = gestern(page);
  await expect(bereich.getByTestId('gestern-stunde')).toHaveCount(24);
  await expect(bereich.getByRole('combobox', { name: 'Tag' })).toHaveValue('2026-12-11');
  expect(urls[0]).toContain('start_date=2026-12-11&end_date=2026-12-11');
  expect(urls[0]).toContain('temperature_2m_previous_day1');

  await bereich.getByText('Was bedeutet Vorlauf?').click();
  await expect(bereich.getByTestId('vorlauf-hilfe')).toBeVisible();

  await bereich.getByRole('combobox', { name: 'Vorlauf' }).selectOption('3');
  await expect.poll(() => urls.at(-1)).toContain('temperature_2m_previous_day3');
  await expect(bereich.getByRole('table')).toContainText('Vorlauf 3 Tage');
});

test('Vorhersage von gestern: bei 360×740 kein horizontaler Überlauf', async ({ page }) => {
  await vorbereiten(page, []);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await expect(page.getByTestId('gestern-stunde')).toHaveCount(24);
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(360);
});
