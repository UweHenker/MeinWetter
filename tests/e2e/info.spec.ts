import { expect, test } from '@playwright/test';

test('TC-14.4 (lokal): Info-Seite zeigt Commit wie version.json und alle Quellenangaben', async ({
  page,
  request,
}) => {
  const v = (await (await request.get('/version.json')).json()) as {
    version: string;
    commit: string;
  };
  await page.goto('/info');
  await expect(page.getByRole('link', { name: 'Info' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByTestId('version')).toHaveText(v.version);
  await expect(page.getByTestId('commit')).toHaveAttribute('title', v.commit);
  await expect(page.getByTestId('quellen')).toContainText('Open-Meteo.com');
  await expect(page.getByTestId('quellen')).toContainText('CC BY 4.0');
  await expect(page.getByTestId('quellen')).toContainText('Deutscher Wetterdienst');
  await expect(page.getByTestId('datenschutz')).toContainText('Koordinaten');
});
