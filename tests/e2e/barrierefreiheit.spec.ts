import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { FIXTURE_JETZT, mockeVorhersage } from './hilfen';

// Ergänzt die Lighthouse-Prüfung (TC-05.8): Lighthouse nutzt für Accessibility dieselben axe-Regeln.
for (const farbschema of ['light', 'dark'] as const) {
  test(`Vorhersage-Ansicht ohne axe-Verstöße (WCAG 2 A/AA, ${farbschema})`, async ({ page }) => {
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
    await expect(page.getByTestId('gestern-stunde')).toHaveCount(24);
    const ergebnis = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(
      ergebnis.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`),
    ).toEqual([]);
  });
}
