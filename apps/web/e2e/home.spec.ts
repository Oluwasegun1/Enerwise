import { expect, test } from '@playwright/test';

test('renders the Energy Intelligence Design System and safety notice', async ({ page }) => {
  await page.goto('/');

  await expect(
    page.getByRole('heading', { name: 'Show the number, and what it rests on.' })
  ).toBeVisible();

  await expect(page.getByText('Preliminary, needs professional review').first()).toBeVisible();
});
