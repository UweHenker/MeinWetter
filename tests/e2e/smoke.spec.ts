import { expect, test } from '@playwright/test';

// TC-01.3: App öffnen → Titel „MeinWetter“ sichtbar
test('Startseite zeigt den Titel MeinWetter', async ({ page }) => {
  await page.goto('./');
  await expect(page).toHaveTitle('MeinWetter');
  await expect(page.getByRole('heading', { level: 1, name: 'MeinWetter' })).toBeVisible();
});
