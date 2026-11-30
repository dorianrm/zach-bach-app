import { expect, test } from '@playwright/test';
import { insertAward, resetBingo, resetCrawl, resetPhotos, resetPins, setPlanView, setTeamsRevealed } from './db';
import { enter, secondPhone, signIn, submitAction } from './helpers';

// Plan follows the phone's clock, so tests set it.
const at = (page: import('@playwright/test').Page, pacific: string) => page.clock.setFixedTime(new Date(`${pacific}-08:00`));

// Leave the switch on Auto for the suites that run after this one.
test.afterAll(async () => {
  await setPlanView('auto');
});

test.beforeEach(async ({ page }) => {
  await Promise.all([resetCrawl(), resetPins(), resetBingo(), resetPhotos(), setPlanView('auto')]);
  await enter(page);
});

test('before the weekend, the yellow border marks the next event only', async ({ page }) => {
  await at(page, '2026-12-18T15:00:00');
  await page.goto('/');
  const next = page.getByRole('article').filter({ has: page.getByText('Next', { exact: true }) });
  await expect(next).toHaveCount(1);
  await expect(next.getByRole('heading', { name: 'Dinner at Fogo de Chao' })).toBeVisible();
  // The Final round keeps its badge, not the border.
  await expect(page.getByRole('article').filter({ hasText: 'Private airsoft' })).not.toHaveClass(/border-highlight/);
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


test('during the crawl, Plan shows it big with the race, what is next, and your tiles', async ({ page }) => {
  await setTeamsRevealed(true);
  await insertAward({ team_id: 'red', points: 3, source: 'bonus' });
  await signIn(page, 'Alex Weirth');
  await page.goto('/bingo'); // Creates the bingo card the tile reads.
  await at(page, '2026-12-18T22:00:00');
  await page.goto('/');

  const now = page.getByRole('region', { name: 'Happening now' });
  await expect(now.getByRole('heading', { name: 'Bar crawl' })).toBeVisible();
  await expect(now.getByRole('link', { name: 'Open the race' })).toHaveAttribute('href', '/crawl');
  await expect(page.getByRole('region', { name: 'Up next' })).toContainText('Topgolf');
  await expect(page.getByRole('region', { name: 'Up next' })).toContainText('afternoon');
  await expect(page.getByRole('link', { name: 'Red Squad: 1st with 3 points' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Bingo: best line 1 of 5' })).toBeVisible();
  await expect(page.getByText('No photos yet. Add the first one.')).toBeVisible();
  await expect(page.getByRole('region', { name: 'The weekend' })).toContainText('Dinner at Fogo de Chao (done)');
  // The countdown is gone, and the header is compact.
  await expect(page.getByRole('timer')).toHaveCount(0);
  await page.screenshot({ path: `test-results/screens/${test.info().project.name}-plan-live-crawl.png` });

  await page.getByText('See the full plan').click();
  await expect(page.getByRole('heading', { name: 'Friday, Dec 18' })).toBeVisible();
});

test('between events, Plan shows what is next', async ({ page }) => {
  await signIn(page, 'Alex Weirth');
  await at(page, '2026-12-19T10:00:00');
  await page.goto('/');
  const next = page.getByRole('region', { name: 'Next up' });
  await expect(next.getByRole('heading', { name: 'Topgolf' })).toBeVisible();
  await expect(next.getByRole('link', { name: 'Directions to Topgolf Hillsboro' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Up next' })).toContainText('Dinner and drinks');
});

test('a visitor who has not signed in gets a sign-in tile during the weekend', async ({ page }) => {
  await at(page, '2026-12-18T19:30:00');
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Happening now' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Sign in to see your squad/ })).toHaveAttribute('href', '/join?next=%2F');
});

test('after the weekend, Plan goes back to the full itinerary', async ({ page }) => {
  await at(page, '2026-12-19T23:00:00');
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Saturday, Dec 19' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Happening now' })).toHaveCount(0);
  await expect(page.getByRole('timer')).toHaveCount(0);
});

test('Dorian forces the live view and the itinerary from Plan admin, then sets Auto back', async ({ page, browser }, testInfo) => {
  const guest = await secondPhone(browser, testInfo);
  await signIn(guest, 'Alex Weirth');

  await signIn(page, 'Dorian Raboy');
  await page.goto('/more');
  await page.getByRole('link', { name: 'Plan admin' }).click();
  await expect(page.getByRole('button', { name: 'Auto', pressed: true })).toBeVisible();

  // Before the weekend (the suite runs before Dec 18), Live shows what is next.
  await submitAction(page, 'Live view now');
  await expect(page.getByRole('button', { name: 'Live view now', pressed: true })).toBeVisible();
  await guest.goto('/');
  await expect(guest.getByRole('region', { name: 'Next up' }).getByRole('heading', { name: 'Dinner at Fogo de Chao' })).toBeVisible();
  await expect(guest.getByRole('timer')).toHaveCount(0);

  // During the weekend, Itinerary only keeps the full plan.
  await submitAction(page, 'Itinerary only');
  await at(guest, '2026-12-18T22:00:00');
  await guest.goto('/');
  await expect(guest.getByRole('heading', { name: 'Friday, Dec 18' })).toBeVisible();
  await expect(guest.getByRole('region', { name: 'Happening now' })).toHaveCount(0);

  await submitAction(page, 'Auto');
  await guest.reload();
  await expect(guest.getByRole('region', { name: 'Happening now' })).toBeVisible();
  await guest.context().close();
});

test('a guest cannot reach Plan admin', { tag: '@one-device' }, async ({ page }) => {
  await signIn(page, 'Alex Weirth');
  await page.goto('/admin/plan');
  await expect(page.getByText('This page is for the organizer only.')).toBeVisible();
});

test('the Plan tab gets a live dot while Plan shows the live view, on every tab', async ({ page }) => {
  const dot = page.getByRole('navigation', { name: 'Main' }).getByTestId('live-dot');

  await at(page, '2026-12-18T15:00:00');
  await page.goto('/');
  await expect(page.getByText('Next', { exact: true })).toBeVisible();
  await expect(dot).toHaveCount(0);

  await at(page, '2026-12-18T22:00:00');
  await page.goto('/more');
  await expect(dot).toBeVisible();

  // The switch wins over the clock, on other tabs too.
  await setPlanView('before');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Me' })).toBeVisible();
  await expect(dot).toHaveCount(0);
});
