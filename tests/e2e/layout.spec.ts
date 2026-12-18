import { expect, test, type Page } from '@playwright/test';
import { FIXTURE_JETZT, mockeVorhersage, mockeVorhersageVonGestern } from './hilfen';

/** MW-21: Version im Kopf, Querformat-Layout, Grafik und Kacheln auf einer x-Achse. */
async function vorbereiten(page: Page) {
  await page.clock.setFixedTime(FIXTURE_JETZT);
  await mockeVorhersageVonGestern(page);
  await mockeVorhersage(page);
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
const standort = (page: Page) => page.getByRole('region', { name: 'Standort', exact: true });

test('TC-21.3: Version steht unter „MeinWetter“ und stimmt mit version.json überein', async ({
  page,
  request,
}) => {
  const v = (await (await request.get('/version.json')).json()) as { version: string };
  await vorbereiten(page);
  await page.goto('/');
  const kopf = page.getByTestId('app-version');
  await expect(kopf).toHaveText(`Version ${v.version}`);
  const h1 = await page.getByRole('heading', { level: 1, name: 'MeinWetter' }).boundingBox();
  const box = await kopf.boundingBox();
  expect(box!.y).toBeGreaterThan(h1!.y);
});

test.describe('Querformat 1600 × 900 (Windows-Fenster)', () => {
  test.use({ viewport: { width: 1600, height: 900 } });

  test('TC-21.4: Standort links, Vorhersage rechts daneben, kein Seitenüberlauf', async ({
    page,
  }) => {
    await vorbereiten(page);
    await page.goto('/');
    await expect(page.getByTestId('stunde')).toHaveCount(48);
    const s = (await standort(page).boundingBox())!;
    const v = (await vorhersage(page).boundingBox())!;
    expect(s.x + s.width).toBeLessThanOrEqual(v.x);
    expect(Math.abs(s.y - v.y)).toBeLessThan(2);
    expect(v.width).toBeGreaterThan(1000);
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(1600);
  });

  test('TC-21.5: jede Stundenspalte der Grafik liegt genau über ihrer Kachel', async ({ page }) => {
    await vorbereiten(page);
    await page.goto('/');
    await expect(page.getByTestId('stunde')).toHaveCount(48);
    const abweichung = await page.evaluate(() => {
      const svg = document.querySelector('svg.diagramm')!.getBoundingClientRect();
      const kacheln = [...document.querySelectorAll('[data-testid="stunde"]')];
      const spalte = svg.width / kacheln.length;
      return Math.max(
        ...kacheln.map((k, i) => {
          const r = k.getBoundingClientRect();
          return Math.abs(r.left + r.width / 2 - (svg.left + (i + 0.5) * spalte));
        }),
      );
    });
    expect(abweichung).toBeLessThan(1);
  });
});

test('TC-24.4: Zeitraster „Alle 3 Stunden“ → 16 Kacheln, Grafikspalten decken sich mit den Kacheln', async ({
  page,
}) => {
  await vorbereiten(page);
  await page.goto('/');
  await expect(page.getByTestId('stunde')).toHaveCount(48);
  await page.getByLabel('Zeitraster').selectOption('3');
  await expect(page.getByTestId('stunde')).toHaveCount(16);
  await expect(page.getByTestId('stunde').nth(1)).toContainText('18:00');
  const abweichung = await page.evaluate(() => {
    const svg = document.querySelector('svg.diagramm')!.getBoundingClientRect();
    const kacheln = [...document.querySelectorAll('[data-testid="stunde"]')];
    const spalte = svg.width / kacheln.length;
    return Math.max(
      ...kacheln.map((k, i) => {
        const r = k.getBoundingClientRect();
        return Math.abs(r.left + r.width / 2 - (svg.left + (i + 0.5) * spalte));
      }),
    );
  });
  expect(abweichung).toBeLessThan(1);
  // Bleibt nach Neuladen erhalten.
  await page.reload();
  await expect(page.getByTestId('stunde')).toHaveCount(16);
});

test('TC-25.1: rechte Y-Achse steht direkt an der Grafik (Raster 3 h, breites Fenster)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await vorbereiten(page);
  await page.goto('/');
  await page.getByLabel('Zeitraster').selectOption('3');
  await expect(page.getByTestId('stunde')).toHaveCount(16);
  const grafik = (await page.locator('svg.diagramm').boundingBox())!;
  const rechts = (await page.getByTestId('achse-niederschlag').boundingBox())!;
  const links = (await page.getByTestId('achse-temperatur').boundingBox())!;
  expect(Math.abs(rechts.x - (grafik.x + grafik.width))).toBeLessThan(1);
  expect(Math.abs(links.x + links.width - grafik.x)).toBeLessThan(1);
  await expect(page.getByRole('heading', { name: /Nächste 48 Stunden/ })).toContainText(
    '· alle 3 Stunden',
  );
});

test('TC-25.2: stündlich bei schmalem Fenster scrollt die Grafik, beide Achsen bleiben sichtbar', async ({
  page,
}) => {
  await page.setViewportSize({ width: 800, height: 900 });
  await vorbereiten(page);
  await page.goto('/');
  await expect(page.getByTestId('stunde')).toHaveCount(48);
  const rahmen = (await page.locator('.stundenrahmen').boundingBox())!;
  const rechts = (await page.getByTestId('achse-niederschlag').boundingBox())!;
  expect(rechts.x + rechts.width).toBeLessThanOrEqual(rahmen.x + rahmen.width + 1);
  const scrollbar = await page
    .getByTestId('stundenbereich')
    .evaluate((el) => el.scrollWidth > el.clientWidth);
  expect(scrollbar).toBe(true);
});

test('TC-26.3: Jetzt-Punkt liegt zwischen den Kacheln 15:00 und 16:00 (Uhr 15:30)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await vorbereiten(page);
  await page.goto('/');
  await expect(page.getByTestId('stunde')).toHaveCount(48);
  const punkt = page.getByTestId('jetzt-punkt').locator('circle');
  await expect(punkt).toBeVisible();
  const p = (await punkt.boundingBox())!;
  const k0 = (await page.getByTestId('stunde').nth(0).boundingBox())!;
  const k1 = (await page.getByTestId('stunde').nth(1).boundingBox())!;
  const mitte = p.x + p.width / 2;
  const erwartet = (k0.x + k0.width / 2 + k1.x + k1.width / 2) / 2;
  expect(Math.abs(mitte - erwartet)).toBeLessThan(1);
  await expect(page.getByTestId('jetzt-punkt')).toContainText('Jetzt');
});

test('TC-38.4: Temperaturkurve der Vorhersage ist glatt, Jetzt-Punkt liegt auf ihr', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await vorbereiten(page);
  await page.goto('/');
  await expect(page.getByTestId('stunde')).toHaveCount(48);
  const d = (await page.locator('svg.diagramm path.linie').first().getAttribute('d'))!;
  expect(d).toMatch(/^M[\d.]+,[\d.]+ C/);
  expect(d).not.toMatch(/L/);
  await expect(page.getByTestId('jetzt-punkt')).toBeVisible();
  await page.locator('.stundenrahmen').screenshot({ path: 'test-results/tc-38-kurve.png' });
});

test('TC-29.1: Tagesliste endet rechtsbündig an der rechten Y-Achse (Raster 3 h, breites Fenster)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await vorbereiten(page);
  await page.goto('/');
  await page.getByLabel('Zeitraster').selectOption('3');
  await expect(page.getByTestId('stunde')).toHaveCount(16);
  const achse = (await page.getByTestId('achse-niederschlag').boundingBox())!;
  const achseRechts = achse.x + achse.width;
  const tage = page.getByTestId('tag');
  await expect(tage.first()).toBeVisible();
  for (const i of [0, 1]) {
    const tag = (await tage.nth(i).boundingBox())!;
    expect(Math.abs(tag.x + tag.width - achseRechts)).toBeLessThan(1);
    for (const teil of ['.temps', '.nass']) {
      const b = (await tage.nth(i).locator(teil).boundingBox())!;
      expect(Math.abs(b.x + b.width - achseRechts)).toBeLessThan(1);
    }
  }
  // Deutlich vor dem Fensterrand, nicht mehr am rechten Rand des Inhaltsbereichs.
  const main = (await page.locator('.hauptbereich').boundingBox())!;
  expect(achseRechts).toBeLessThan(main.x + main.width - 50);
});

test('TC-29.2: stündlich bei schmalem Fenster füllt die Tagesliste die Breite der Grafik', async ({
  page,
}) => {
  await page.setViewportSize({ width: 800, height: 900 });
  await vorbereiten(page);
  await page.goto('/');
  await expect(page.getByTestId('stunde')).toHaveCount(48);
  const rahmen = (await page.locator('.stundenrahmen').boundingBox())!;
  const tag = (await page.getByTestId('tag').first().boundingBox())!;
  expect(Math.abs(tag.x + tag.width - (rahmen.x + rahmen.width))).toBeLessThan(1);
  expect(tag.x + tag.width).toBeLessThanOrEqual(800);
});

test('TC-31.1: Vorhersage-Panel endet rechts kurz hinter der rechten Y-Achse (1920 px, Raster 3 h)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1000 });
  await vorbereiten(page);
  await page.goto('/');
  await page.getByLabel('Zeitraster').selectOption('3');
  await expect(page.getByTestId('stunde')).toHaveCount(16);
  const panel = (await page.locator('.card.vorhersage').boundingBox())!;
  const achse = (await page.getByTestId('achse-niederschlag').boundingBox())!;
  const haupt = (await page.locator('.hauptbereich').boundingBox())!;
  const rand = panel.x + panel.width - (achse.x + achse.width);
  expect(rand).toBeGreaterThanOrEqual(0);
  expect(rand).toBeLessThanOrEqual(20);
  expect(panel.x + panel.width).toBeLessThan(haupt.x + haupt.width - 100);
});

test('TC-31.2: stündlich bei schmalem Fenster füllt das Panel die Breite, kein Seitenüberlauf', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1100, height: 900 });
  await vorbereiten(page);
  await page.goto('/');
  await expect(page.getByTestId('stunde')).toHaveCount(48);
  const panel = (await page.locator('.card.vorhersage').boundingBox())!;
  const haupt = (await page.locator('.hauptbereich').boundingBox())!;
  expect(Math.abs(panel.x + panel.width - (haupt.x + haupt.width))).toBeLessThan(1);
  const ueberlauf = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(ueberlauf).toBe(false);
});

test('TC-31.3: Rückblick-Panel so breit wie das Vorhersage-Panel (3 h), Tabelle rückt zusammen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1000 });
  await vorbereiten(page);
  await page.goto('/');
  await page.getByLabel('Zeitraster').selectOption('3');
  await expect(page.getByTestId('stunde')).toHaveCount(16);
  const v = (await page.locator('.card.vorhersage').boundingBox())!;
  await page.getByRole('link', { name: 'Rückblick' }).click();
  await expect(page.getByTestId('gestern-stunde')).toHaveCount(24);
  const r = (await page.locator('.card.rueckblick').boundingBox())!;
  expect(Math.abs(r.x - v.x)).toBeLessThan(1);
  expect(Math.abs(r.width - v.width)).toBeLessThan(1);
  const tabelle = (await page.locator('.gestern-tabelle').boundingBox())!;
  expect(tabelle.width).toBeLessThan(r.width / 2);
});

test('TC-33.4: Tagesabschnitte stehen genau unter den Kacheln ihres Tages (Raster 3 h)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await vorbereiten(page);
  await page.goto('/');
  await page.getByLabel('Zeitraster').selectOption('3');
  await expect(page.getByTestId('stunde')).toHaveCount(16);
  const abschnitte = page.getByTestId('tagesabschnitt');
  await expect(abschnitte).toHaveText(['Samstag', 'Sonntag', 'Montag']);
  const kacheln = page.getByTestId('stunde');
  for (let i = 0; i < 3; i++) {
    const a = abschnitte.nth(i);
    const start = Number(await a.getAttribute('data-start'));
    const anzahl = Number(await a.getAttribute('data-anzahl'));
    const box = (await a.boundingBox())!;
    const erste = (await kacheln.nth(start).boundingBox())!;
    const letzte = (await kacheln.nth(start + anzahl - 1).boundingBox())!;
    expect(Math.abs(box.x - erste.x)).toBeLessThan(1);
    expect(Math.abs(box.x + box.width - (letzte.x + letzte.width))).toBeLessThan(1);
    expect(box.y).toBeGreaterThan(erste.y + erste.height);
  }
});
