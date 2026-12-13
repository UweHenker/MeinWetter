import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { FIXTURE_JETZT, mockeVorhersageVonGestern, VORHERSAGE_FIXTURE } from './hilfen';

const ICON_D2_FIXTURE = readFileSync(
  join(import.meta.dirname, '..', 'fixtures', 'open-meteo', 'forecast-berlin-icon-d2-7d.json'),
  'utf8',
);

/** Berlin als letzter Standort; Antworten je nach `models=` aus den echten Fixtures. */
async function vorbereiten(page: Page, jetzt: Date, urls: string[] = []) {
  await page.clock.setFixedTime(jetzt);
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
  await mockeVorhersageVonGestern(page);
  await page.route('https://api.open-meteo.com/**', (route) => {
    const url = route.request().url();
    urls.push(url);
    const body = url.includes('models=icon_d2') ? ICON_D2_FIXTURE : VORHERSAGE_FIXTURE;
    return route.fulfill({ contentType: 'application/json', body });
  });
}

const einstellungen = (page: Page) => page.getByRole('region', { name: 'Einstellungen' });

test('TC-06.5: Einstellungen ändern, neu laden → Einstellungen erhalten', async ({ page }) => {
  const urls: string[] = [];
  await vorbereiten(page, FIXTURE_JETZT, urls);
  await page.goto('/');
  await expect(page.getByTestId('stunde')).toHaveCount(48);
  await expect(page.getByTestId('jetzt')).toContainText('°C');

  await einstellungen(page).getByLabel('Temperatur').selectOption('F');
  await einstellungen(page).getByLabel('Wind').selectOption('ms');
  await expect(page.getByTestId('jetzt')).toContainText('°F');
  await expect(page.getByTestId('jetzt')).toContainText('m/s');
  await einstellungen(page).getByLabel('Wettermodell').selectOption('icon_d2');
  await expect(page.getByTestId('modell')).toHaveText('DWD ICON-D2');
  await expect.poll(() => urls.some((u) => u.includes('models=icon_d2'))).toBe(true);

  await page.reload();
  await expect(einstellungen(page).getByLabel('Wettermodell')).toHaveValue('icon_d2');
  await expect(einstellungen(page).getByLabel('Temperatur')).toHaveValue('F');
  await expect(einstellungen(page).getByLabel('Wind')).toHaveValue('ms');
  await expect(page.getByTestId('modell')).toHaveText('DWD ICON-D2');
});

test('TC-06.2: ICON-D2 nach etwa 48 h → Hinweis „Keine Daten für dieses Modell“', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'meinwetter.einstellungen',
      JSON.stringify({ modell: 'icon_d2', temperatur: 'C', wind: 'kmh' }),
    );
  });
  // Die ICON-D2-Fixture beginnt am 13.12.2026 um 00:00 Uhr Berliner Zeit.
  await vorbereiten(page, new Date('2026-12-13T01:30:00+01:00'));
  await page.goto('/');
  await expect(page.getByTestId('stunde')).toHaveCount(46);
  await expect(page.getByTestId('keine-daten').first()).toContainText(
    'Keine Daten für dieses Modell ab Morgen, 23:00 Uhr',
  );
  await expect(page.getByTestId('tag')).toHaveCount(1);
  await expect(page.getByTestId('stunde').last()).not.toContainText('–');
});
