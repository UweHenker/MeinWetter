import { expect, test } from '@playwright/test';

// TC-01.3: App öffnen → Titel „MeinWetter“ sichtbar
test('Startseite zeigt den Titel MeinWetter', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('MeinWetter');
  await expect(page.getByRole('heading', { level: 1, name: 'MeinWetter' })).toBeVisible();
});

test('Seite hat bei 360 px Breite keinen horizontalen Überlauf', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(360);
});
