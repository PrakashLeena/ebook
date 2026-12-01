import { expect, test } from '@playwright/test';

test('home links to a language landing page and its level choices', async ({ page }) => {
  await page.goto('/');

  const tamilLink = page.locator('a[href="/ta"]');
  await expect(tamilLink).toBeVisible();
  await tamilLink.click();

  await expect(page).toHaveURL(/\/ta$/);
  await expect(page.locator('a[href="/ta/al"]')).toBeVisible();
});
