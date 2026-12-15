import { expect, test } from '@playwright/test';
import { resetPins } from './db';
import { enter, signIn } from './helpers';

// Phone-screen screenshots for a visual check: test-results/screens/
// Viewport shots, not full-page: full-page capture misplaces the fixed tab bar.
// Each shot waits for streamed content, so it never captures a "Loading…" state.
test('phone screenshots', async ({ page }, testInfo) => {
  await resetPins();
  await enter(page);
  const shot = (name: string) => page.screenshot({ path: `test-results/screens/${testInfo.project.name}-${name}.png` });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Friday, Dec 18' })).toBeVisible();
  await shot('plan');

  await page.goto('/join');
  await expect(page.getByRole('button', { name: 'Alex Weirth', exact: true })).toBeVisible();
  await shot('join');

  await page.getByRole('button', { name: 'Alex Weirth', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Set PIN' })).toBeVisible();
  await shot('join-setup');
  // The guest must reach Set PIN without scrolling: it has to end above the fixed tab bar.
  const button = await page.getByRole('button', { name: 'Set PIN' }).boundingBox();
  const tabBar = await page.getByRole('navigation', { name: 'Main' }).boundingBox();
  expect(button!.y + button!.height).toBeLessThanOrEqual(tabBar!.y);

  await page.goto('/more');
  await expect(page.getByText('Not signed in yet.')).toBeVisible();
  await shot('more');

  await signIn(page, 'Alex Weirth');
  await page.goto('/more/pin');
  await expect(page.getByRole('button', { name: 'Change PIN' })).toBeVisible();
  await shot('change-pin');
  // Same rule as Set PIN: the submit button ends above the fixed tab bar.
  const change = await page.getByRole('button', { name: 'Change PIN' }).boundingBox();
  expect(change!.y + change!.height).toBeLessThanOrEqual(tabBar!.y);
});

// A control scrolled into view stops above the fixed tab bar, not under it (scroll-padding-bottom
// in globals.css). Guest PINs is the last organizer link on Me, below the first screen.
test('a link scrolled into view ends above the tab bar', async ({ page }) => {
  await enter(page);
  await signIn(page, 'Dorian Raboy');
  await page.goto('/more');
  const last = page.getByRole('link', { name: 'Guest PINs' });
  // 'nearest' brings it in at the bottom edge, as a focused field or a click does.
  await last.evaluate((el) => el.scrollIntoView({ block: 'nearest' }));
  const link = (await last.boundingBox())!;
  const tabBar = (await page.getByRole('navigation', { name: 'Main' }).boundingBox())!;
  expect(link.y + link.height).toBeLessThanOrEqual(tabBar.y);
});
