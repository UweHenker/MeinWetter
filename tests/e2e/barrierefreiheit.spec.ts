import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { FIXTURE_JETZT, mockeVorhersage } from './hilfen';

// Ergänzt die Lighthouse-Prüfung (TC-05.8): Lighthouse nutzt für Accessibility dieselben axe-Regeln.
for (const farbschema of ['light', 'dark'] as const) {
  test(`Vorhersage, Rückblick und Genauigkeit ohne axe-Verstöße (WCAG 2 A/AA, ${farbschema})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: farbschema });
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
    const pruefe = async () => {
      const ergebnis = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
      expect(
        ergebnis.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`),
      ).toEqual([]);
    };
    await pruefe();
    // Rückblick (MW-10): stündlich und Tageszusammenfassung
    await page.getByRole('link', { name: 'Rückblick' }).click();
    await expect(page.getByTestId('gestern-stunde')).toHaveCount(24);
    await pruefe();
    await page.getByRole('button', { name: 'Tageszusammenfassung' }).click();
    await expect(page.getByTestId('tages-tabelle')).toBeVisible();
    await pruefe();
    // Genauigkeit (MW-12): Die Mocks liefern keine Modellspalten, die Rangliste ist trotzdem da.
    await page.getByRole('link', { name: 'Genauigkeit' }).click();
    await expect(page.getByTestId('rangliste')).toBeVisible();
    await pruefe();
  });
}
