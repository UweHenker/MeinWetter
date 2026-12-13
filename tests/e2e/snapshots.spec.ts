import { expect, test } from '@playwright/test';
import { FIXTURE_JETZT, mockeVorhersage } from './hilfen';

test('TC-11.3: Rückblick bietet „Meine gespeicherte Vorhersage“ nur mit Snapshot an', async ({
  page,
}) => {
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
  // 12.12., 15:30 Uhr: Vorhersage laden → Snapshot für 12.12. 15:00 bis 14.12. 14:00.
  await page.goto('/');
  await expect(page.getByTestId('tag')).toHaveCount(7);
  await expect(page.getByTestId('snapshot-anzahl')).toContainText('gespeichert');
  await page.reload();
  await expect(page.getByTestId('snapshot-anzahl')).toContainText('1 gespeichert');

  // Gestern (11.12.) gibt es keinen Snapshot → Quelle ausgeblendet.
  await page.getByRole('link', { name: 'Rückblick' }).click();
  await expect(page.getByTestId('gestern-stunde').first()).toBeVisible();
  await expect(page.getByTestId('vorhersage-quelle')).toHaveCount(0);

  // Am Folgetag ist der 12.12. „gestern“ → Quelle mit Zeitpunkt sichtbar.
  await page.clock.setFixedTime(new Date('2026-12-13T10:00:00+01:00'));
  await page.reload();
  const quelle = page.getByTestId('vorhersage-quelle');
  await expect(quelle).toBeVisible();
  await expect(quelle.locator('option').nth(1)).toHaveText(
    /Meine gespeicherte Vorhersage vom 12\.12\., 15:30 Uhr/,
  );
  await quelle.selectOption({ index: 1 });
  await expect(page.getByRole('combobox', { name: 'Vorlauf' })).toBeDisabled();
  await expect(page.getByRole('table')).toHaveAccessibleName(/meine gespeicherte Vorhersage/);
  // Der Snapshot beginnt um 15:00; diese Stunde hat einen Vorhersagewert (Ist kann fehlen).
  await expect(page.getByTestId('gestern-stunde').filter({ hasText: /^15:00\d/ })).toHaveCount(1);
});

test('TC-11.4 (UI): Export als CSV mit Kopfzeile', async ({ page }) => {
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
  await expect
    .poll(async () => {
      await page.getByRole('button', { name: 'Als CSV exportieren' }).click();
      return page.getByRole('status').filter({ hasText: 'exportiert' }).textContent();
    })
    .toContain('1 Snapshots');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Als CSV exportieren' }).click();
  const datei = await download;
  const pfad = await datei.path();
  const { readFileSync } = await import('node:fs');
  const zeilen = readFileSync(pfad, 'utf8').trimEnd().split('\n');
  expect(zeilen[0]).toMatch(/^abgerufen_utc,modell,/);
  expect(zeilen).toHaveLength(49);
});
