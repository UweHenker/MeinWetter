import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';

export const VORHERSAGE_FIXTURE = readFileSync(
  join(import.meta.dirname, '..', 'fixtures', 'open-meteo', 'forecast-berlin-7d.json'),
  'utf8',
);

/** Zeitpunkt passend zur Fixture: 12.12.2026, 15:30 Uhr in Berlin. */
export const FIXTURE_JETZT = new Date('2026-12-12T15:30:00+01:00');

/** Open-Meteo-Vorhersage wird gemockt; echte Wetter-Hosts werden in E2E-Tests nie aufgerufen. */
export async function mockeVorhersage(page: Page, verzoegerungMs = 0) {
  await page.route('https://api.open-meteo.com/**', async (route) => {
    if (verzoegerungMs) await new Promise((r) => setTimeout(r, verzoegerungMs));
    await route.fulfill({ contentType: 'application/json', body: VORHERSAGE_FIXTURE });
  });
}
