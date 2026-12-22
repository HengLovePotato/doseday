import { expect, test } from './fixtures';

// A new user's first session: register, add a medication with a schedule, take and undo a dose,
// log an as-needed dose, log a refill and archive.
test('new user: register, add medications, log doses and a refill', async ({ page, isMobile }) => {
  const email = `e2e-${Date.now()}-${isMobile ? 'm' : 'd'}@example.com`;
  await page.goto('/register');
  await page.getByLabel('Your name').fill('Playwright Tester');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('a long password');
  await page.getByLabel('Time zone').selectOption('UTC');
  await page.getByRole('button', { name: 'Create account' }).click();

  // New accounts land on "Add medication".
  await expect(page.getByRole('heading', { name: 'Add medication' })).toBeVisible();
  await page.getByLabel('Name').fill('Lisinopril');
  await page.getByLabel('Strength').fill('10 mg');
  await page.getByLabel('Stock on hand (tablet)').fill('3');
  await page.getByLabel('Dose time 1').fill('00:00');
  await page.getByRole('button', { name: 'Save medication' }).click();
  await expect(page.getByRole('heading', { name: 'Lisinopril' })).toBeVisible();
  await expect(page.getByText('Once daily at 00:00')).toBeVisible();

  // Take today's dose from Today, then undo it.
  await page.goto('/');
  const card = page.getByRole('article', { name: 'Lisinopril at 00:00' });
  await card.getByRole('button', { name: 'Take' }).click();
  await expect(card.getByText(/Taken/).first()).toBeVisible();
  await expect(page.getByRole('img', { name: '1 of 1 doses taken' })).toBeVisible();
  await card.getByRole('button', { name: 'Undo' }).click();
  await expect(card.getByRole('button', { name: 'Take' })).toBeVisible();
  await card.getByRole('button', { name: 'Take' }).click();
  await expect(page.getByRole('img', { name: '1 of 1 doses taken' })).toBeVisible();

  // Stock is low, so Today warns about it.
  await expect(page.getByRole('region', { name: 'Refill alerts' })).toContainText('Lisinopril');

  // Add an as-needed medication and log a dose; the minimum gap then blocks another.
  await page.goto('/medications/new');
  await page.getByLabel('Name').fill('Ibuprofen');
  await page.getByLabel('Stock on hand (tablet)').fill('24');
  await page.getByText('As needed', { exact: true }).click();
  await page.getByRole('button', { name: 'Save medication' }).click();
  await expect(page.getByText(/As needed · max 4 in 24 h · 4 h apart/)).toBeVisible();
  await page.goto('/');
  const prn = page.getByRole('article', { name: 'Ibuprofen as needed' });
  await prn.getByRole('button', { name: 'Log dose' }).click();
  await expect(prn.getByText('1 of 4 in the last 24 h')).toBeVisible();
  await expect(prn.getByRole('button', { name: 'Log dose' })).toBeDisabled();
  await expect(prn.getByText(/Next dose allowed/)).toBeVisible();

  // Log a refill on the medication page; the alert clears.
  await page.goto('/medications');
  await page.getByRole('link', { name: /Lisinopril/ }).click();
  await page.getByLabel('Quantity (tablet)').fill('30');
  await page.getByRole('button', { name: 'Log refill' }).click();
  await expect(page.getByText('32 tablets', { exact: true })).toBeVisible();

  // History shows the taken dose.
  await page.goto('/history');
  await expect(page.getByRole('heading', { name: 'Dose log' })).toBeVisible();
  await expect(page.getByText('Lisinopril').first()).toBeVisible();

  // Archive: it disappears from Today.
  await page.goto('/medications');
  await page.getByRole('link', { name: /Lisinopril/ }).click();
  await page.getByRole('button', { name: 'Archive' }).click();
  await page.getByRole('button', { name: 'Archive' }).last().click();
  await expect(page.getByRole('button', { name: 'Restore' })).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('article', { name: 'Lisinopril at 00:00' })).toHaveCount(0);

  // Sign out returns to the login page.
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
});
