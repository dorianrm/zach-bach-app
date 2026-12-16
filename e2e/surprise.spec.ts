import { expect, test } from '@playwright/test';
import { resetPins, setBingoMode, setPlanView, setSurprise } from './db';
import { enter, signIn } from './helpers';

// The real server clock is before the weekend, so Itinerary means "hidden" for Zach here. The Plan
// view switch moves him to live.
const REAL = ['Fogo', 'Bar crawl', 'Topgolf', 'Steeplejack', 'Airsoft', 'Brazilian'];

test.beforeEach(async ({ page }) => {
  await Promise.all([resetPins(), setPlanView('before'), setSurprise(true), setBingoMode('open')]);
  await enter(page);
});

test.afterAll(async () => {
  await Promise.all([setPlanView('before'), setSurprise(false)]);
});

test('before the weekend Zach sees the censored plan and only Plan and Me', async ({ page }) => {
  await signIn(page, 'Zach Luis');
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Mystery activity + lunch' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Night out' })).toBeVisible();
  await expect(page.getByText('Downtown Portland')).toBeVisible();
  await expect(page.getByText('Bring: a charged phone')).toBeVisible();
  for (const text of REAL) await expect(page.locator('body')).not.toContainText(text);
  await expect(page.getByRole('button', { name: 'Add to calendar' })).toHaveCount(0);

  const bar = page.getByRole('navigation', { name: 'Main' });
  await expect(bar.getByRole('link')).toHaveText(['Plan', 'Me']);
  await page.screenshot({ path: `test-results/screens/${test.info().project.name}-zach-hidden.png`, animations: 'disabled' });
});

test('switching tabs never flashes the hidden tabs on Zach\'s bar', async ({ page }) => {
  await signIn(page, 'Zach Luis');
  await page.goto('/');
  const bar = page.getByRole('navigation', { name: 'Main' });
  await expect(bar.getByRole('link')).toHaveCount(2);
  // Until React has hydrated the links, a tap is a full page load and loses the observer below.
  await page.waitForFunction(() => {
    const link = document.querySelector('nav[aria-label="Main"] a');
    return !!link && Object.keys(link).some((k) => k.startsWith('__reactProps'));
  });
  // Watch the bar across client-side tab changes. The fallback must not list another tab.
  await page.evaluate(() => {
    const w = window as unknown as { seen: string[] };
    w.seen = [];
    new MutationObserver(() => {
      const text = document.querySelector('nav[aria-label="Main"]')?.textContent ?? '';
      if (/Bingo|Crawl|Photos/.test(text)) w.seen.push(text);
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  for (const tab of ['Me', 'Plan', 'Me', 'Plan']) {
    await bar.getByRole('link', { name: tab }).click();
    await expect(bar.getByRole('link', { name: tab })).toHaveAttribute('aria-current', 'page');
  }
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual([]);
});

test('reloading never flashes the hidden tabs on Zach\'s bar', async ({ page }) => {
  await signIn(page, 'Zach Luis');
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveCount(2);
  // The phone remembers the answer once the page has handed it over.
  await expect.poll(() => page.evaluate(() => localStorage.getItem('hidden-tabs'))).toBe('["bingo","crawl","photos"]');
  // From the start of the next load, look at every frame for a visible Bingo, Crawl or Photos tab.
  await page.addInitScript(() => {
    const w = window as unknown as { shown: string[] };
    w.shown = [];
    const look = () => {
      for (const tab of ['bingo', 'crawl', 'photos']) {
        const el = document.querySelector(`nav [data-tab="${tab}"]`);
        if (el && (el as HTMLElement).offsetParent !== null) w.shown.push(tab);
      }
      requestAnimationFrame(look);
    };
    look();
  });
  await page.reload();
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveCount(2);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as unknown as { shown: string[] }).shown)).toEqual([]);
});

test('before the weekend Zach is kept out of the tabs, the polls and the calendar file', { tag: '@one-device' }, async ({ page }) => {
  await signIn(page, 'Zach Luis');
  for (const path of ['/bingo', '/crawl', '/photos']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/$/);
  }
  expect((await page.request.get('/api/state')).status()).toBe(403);
  expect((await page.request.get('/api/bingo')).status()).toBe(403);
  expect((await page.request.get('/api/calendar.ics')).status()).toBe(403);
});

test('a visitor who has not signed in gets the same surprise, and the real plan after signing in', { tag: '@one-device' }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Mystery activity + lunch' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sign in to see the full plan.' })).toBeVisible();
  for (const text of REAL) await expect(page.locator('body')).not.toContainText(text);
  await expect(page.getByRole('button', { name: 'Add to calendar' })).toHaveCount(0);
  const bar = page.getByRole('navigation', { name: 'Main' });
  await expect(bar.getByRole('link')).toHaveText(['Plan', 'Me']);
  expect((await page.request.get('/api/calendar.ics')).status()).toBe(403);

  // The same phone, now signed in as another guest: the real plan and every tab.
  await signIn(page, 'Alex Weirth');
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Dinner at Fogo de Chao' })).toBeVisible();
  await expect(bar.getByRole('link')).toHaveCount(5);
  await expect(page.getByRole('link', { name: 'Sign in to see the full plan.' })).toHaveCount(0);
});

test('another guest sees the full plan and every tab', { tag: '@one-device' }, async ({ page }) => {
  await signIn(page, 'Alex Weirth');
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Dinner at Fogo de Chao' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveCount(5);
  expect((await page.request.get('/api/state')).status()).toBe(200);
});

test('once Plan is live Zach gets every tab and the live view, with every event vague', async ({ page }) => {
  await setPlanView('live');
  await signIn(page, 'Zach Luis');
  await page.clock.setFixedTime(new Date('2026-12-19T09:00:00-08:00'));
  await page.goto('/');
  const hero = page.getByRole('region', { name: 'Next up' });
  await expect(hero.getByRole('heading', { name: 'Mystery activity + lunch' })).toBeVisible();
  // The same live view as every guest: Up next, the weekend timeline and the full plan.
  await expect(page.getByRole('region', { name: 'Up next' })).toContainText('Food and drinks');
  const weekend = page.getByRole('region', { name: 'The weekend' });
  await expect(weekend).toContainText('Night out');
  await expect(weekend).toContainText('Mystery activity');
  await page.getByText('See the full plan').click();
  await expect(page.getByRole('heading', { name: 'Saturday, Dec 19' })).toBeVisible();
  for (const text of REAL) await expect(page.locator('body')).not.toContainText(text);
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveCount(5);
  await expect(page.getByRole('button', { name: 'Add to calendar' })).toHaveCount(0);
  await page.goto('/bingo');
  await expect(page).toHaveURL(/\/bingo$/);
  await page.goto('/crawl');
  await expect(page).toHaveURL(/\/crawl$/);
});

test('Dorian turns the surprise off from Plan admin and Zach sees the real plan', { tag: '@one-device' }, async ({ page }) => {
  await signIn(page, 'Dorian Raboy');
  await page.goto('/admin/plan');
  const saved = page.waitForResponse((r) => r.request().method() === 'POST');
  await page.getByRole('list', { name: "Zach's surprise" }).getByRole('button', { name: 'Off' }).click();
  await saved;
  await expect(page.getByRole('button', { name: 'Off', pressed: true })).toBeVisible();

  // Leave the admin page first: signIn reloads the current page, which Zach may not open.
  await page.goto('/more');
  await signIn(page, 'Zach Luis');
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Dinner at Fogo de Chao' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveCount(5);
});
