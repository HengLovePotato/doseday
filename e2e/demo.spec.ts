import { expect, signIn, test } from './fixtures';

// Read-only tour of the seeded demo account (npm run db:seed), safe to run on both projects.
test('demo account: today, medications, history and refills', async ({ page, isMobile }) => {
  await signIn(page, 'aisha@doseday.app', 'doseday-demo');
  await expect(page.getByRole('heading', { name: 'As needed' })).toBeVisible();
  await expect(page.getByRole('article', { name: 'Paracetamol as needed' })).toBeVisible();

  const nav = page.getByRole('navigation', {
    name: isMobile ? 'Main mobile' : 'Main',
    exact: true,
  });
  await nav.getByRole('link', { name: 'Medications' }).click();
  await expect(page.getByRole('heading', { name: 'Medications', level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: /Metformin/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Amoxicillin/ })).toHaveCount(0);
  await page.getByLabel('Show archived').check();
  await expect(page.getByRole('link', { name: /Amoxicillin/ })).toBeVisible();

  await page.getByRole('link', { name: /Atorvastatin/ }).click();
  await expect(page.getByRole('heading', { name: 'Atorvastatin' })).toBeVisible();
  await expect(page.getByText('Daily at 21:30', { exact: false })).toBeVisible();

  await nav.getByRole('link', { name: 'History' }).click();
  await expect(page.getByText('Day by day')).toBeVisible();
  await page.getByRole('button', { name: '7 days' }).click();
  await expect(
    page.getByRole('list', { name: 'Adherence by day' }).getByRole('listitem'),
  ).not.toHaveCount(0);

  await nav.getByRole('link', { name: 'Refills' }).click();
  await expect(page.getByRole('row', { name: /Atorvastatin/ })).toBeVisible();
});
