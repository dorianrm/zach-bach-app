import { expect, test } from '@playwright/test';
import { resetCrawl, setTeamsRevealed } from './db';
import { enter } from './helpers';

test.beforeEach(async ({ page }) => {
  await resetCrawl();
  await enter(page);
});

test('the squads card shows until Dorian reveals the squads, then goes', async ({ page }) => {
  await page.goto('/');
  const teaser = page.getByRole('link', { name: /Squads revealed soon/ });
  await expect(teaser).toBeVisible();
  await expect(teaser).toHaveAttribute('href', '/crawl');

  await setTeamsRevealed(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Friday, Dec 18' })).toBeVisible();
  await expect(teaser).toHaveCount(0);
});

test('the itinerary keeps every detail: time hints, addresses and arrive early', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Saturday, Dec 19' })).toBeVisible();
  await expect(page.getByText('afternoon', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Oregon Airsoft Arena, Hillsboro' })).toBeVisible();
  await expect(page.getByText('Arrive 15-30 min early.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add to calendar' })).toBeVisible();
  await expect(page.getByText('Pay Dorian')).toHaveCount(0);
});
