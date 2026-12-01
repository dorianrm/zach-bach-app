import { expect, test } from '@playwright/test';
import { teaser } from '../content/crawl';
import { insertAward, resetCrawl, resetPins, setTeamsRevealed } from './db';
import { enter, secondPhone, signIn, submitAction } from './helpers';

test.beforeEach(async ({ page }) => {
  await Promise.all([resetPins(), resetCrawl()]);
  await enter(page);
});

test('before the reveal, guests see no rosters, even in /api/state', { tag: '@one-device' }, async ({ page }) => {
  await signIn(page, 'Alex Weirth');
  await page.goto('/crawl');
  await expect(page.getByText('Teams are revealed after Friday dinner.')).toBeVisible();
  // The rules wait for the reveal too. A one-line teaser says what the crawl is.
  await expect(page.getByRole('heading', { name: 'Rules' })).toHaveCount(0);
  await expect(page.getByText(teaser)).toBeVisible();

  const state = await page.request.get('/api/state');
  // Bingo winners are names only, so they may show before the reveal.
  expect(await state.json()).toEqual({ teamsRevealed: false, bingoWinners: expect.any(Array) });
});

test('/api/state needs a joined guest', { tag: '@one-device' }, async ({ page }) => {
  const res = await page.request.get('/api/state');
  expect(res.status()).toBe(401);
});

test('Dorian reveals the teams, a guest phone shows them within ~5 s, and hiding takes them back', async ({ page, browser }, testInfo) => {
  // The guest phone stays on /crawl and is never reloaded.
  const guest = await secondPhone(browser, testInfo);
  await signIn(guest, 'Alex Weirth');
  await guest.goto('/crawl');
  await expect(guest.getByText('Teams are revealed after Friday dinner.')).toBeVisible();
  await guest.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-hidden.png`, animations: 'disabled' });

  await signIn(page, 'Dorian Raboy');
  await page.goto('/more');
  // One tap from More's Organizer section.
  await page.getByRole('link', { name: 'Crawl admin' }).click();
  // Rosters show to Dorian before the reveal.
  await expect(page.getByText('Alex Weirth, Dorian Raboy')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hidden', pressed: true })).toBeVisible();
  // One tap reveals.
  await submitAction(page, 'Open');
  await expect(page.getByRole('button', { name: 'Open', pressed: true })).toBeVisible();
  await expect(page.getByText('Teams are revealed.')).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Teams revealed.');
  // The three states sit in one row, so all three fit on the phone.
  const row = page.getByRole('list', { name: 'Crawl switch' }).getByRole('button');
  const tops = await row.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top));
  expect(new Set(tops).size).toBe(1);
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-admin-switch.png` });

  const red = guest.getByRole('listitem', { name: /Red Squad: 0 points, your squad/ });
  await expect(red).toBeVisible({ timeout: 8_000 });
  await expect(red.getByText('Alex Weirth, Dorian Raboy')).toBeVisible();
  await expect(guest.getByRole('listitem', { name: /Gray Squad: 0 points$/ })).toBeVisible();
  // The race: no stop yet, both stops still hollow on the route.
  await expect(guest.getByRole('heading', { name: 'The race' })).toBeVisible();
  await expect(guest.getByText('2 stops')).toBeVisible();
  await expect(guest.getByRole('list', { name: 'Route' }).getByRole('listitem', { name: /upcoming/ })).toHaveCount(2);
  await expect(guest.getByText('No points yet.')).toBeVisible();
  await expect(guest.getByRole('heading', { name: 'Rules' })).toBeVisible();
  await guest.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl.png` });

  // A reveal tapped too early can be hidden again.
  await submitAction(page, 'Hidden');
  await expect(page.getByText('Teams are hidden.')).toBeVisible();
  await expect(guest.getByText('Teams are revealed after Friday dinner.')).toBeVisible({ timeout: 8_000 });
  await guest.context().close();
});

test('undo skips bingo and blackout rows, which come from guests', async ({ page }) => {
  await setTeamsRevealed(true);
  await insertAward({ team_id: 'red', points: 1, source: 'bonus', created_at: '2026-12-19T05:00:00Z' });
  await insertAward({ team_id: 'gray', points: 3, source: 'bingo', note: 'Bingo 1st', created_at: '2026-12-19T05:10:00Z' });
  await insertAward({ team_id: 'red', points: 3, source: 'blackout', note: 'Bingo blackout', created_at: '2026-12-19T05:20:00Z' });

  await signIn(page, 'Dorian Raboy');
  await page.goto('/admin/crawl');
  // The newest rows are bingo, so undo offers the older bonus.
  await expect(page.getByText('Last award: +1 Red Squad: Bonus')).toBeVisible();
  await submitAction(page, 'Undo last');
  await expect(page.getByRole('status')).toHaveText('Undid +1 Red Squad: Bonus');
  await expect(page.getByText('No awards to undo.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Undo last' })).toBeDisabled();

  const gray = page.getByRole('listitem').filter({ hasText: 'Gray Squad' }).filter({ hasText: 'Point history' });
  await expect(gray.getByText('3', { exact: true })).toBeVisible();
  const red = page.getByRole('listitem').filter({ hasText: 'Red Squad' }).filter({ hasText: 'Point history' });
  await expect(red.getByText('3', { exact: true })).toBeVisible();
});

test('a mock crawl runs end to end with a guest phone watching', async ({ page, browser }, testInfo) => {
  test.setTimeout(90_000);
  await setTeamsRevealed(true);
  const guest = await secondPhone(browser, testInfo);
  await signIn(guest, 'Alex Weirth');
  await guest.goto('/crawl');
  await expect(guest.getByText('First stop revealed soon.')).toBeVisible();
  await expect(guest.getByText('Squad chant')).toBeVisible();
  // Upcoming stops never reach the browser.
  expect(JSON.stringify(await (await guest.request.get('/api/state')).json())).not.toContain('Test Stop');

  await signIn(page, 'Dorian Raboy');
  await page.goto('/admin/crawl');
  await expect(page.getByText('No awards to undo.')).toBeVisible();
  const toast = page.getByRole('status');

  // Reveal stop A: two taps.
  await page.getByText('Reveal next stop: Test Stop A').click();
  await submitAction(page, 'Yes, reveal the stop');
  await expect(page.getByText('Reveal next stop: Test Stop B')).toBeVisible();
  await expect(guest.getByRole('heading', { name: 'Test Stop A' })).toBeVisible({ timeout: 8_000 });
  await expect(guest.getByRole('link', { name: '1 Main St, Portland, OR' })).toHaveAttribute('href', /maps\.google\.com/);
  expect(JSON.stringify(await (await guest.request.get('/api/state')).json())).not.toContain('Test Stop B');

  // Award: pick the challenge, then tap the squad.
  await page.getByText('Photo with the bartender · +2').click();
  await submitAction(page, '+2 Red Squad');
  await expect(toast).toHaveText('+2 Red Squad: Photo with the bartender');
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-admin.png` });
  const challenges = guest.getByRole('list', { name: 'Challenges at this stop' });
  const photo = challenges.getByRole('listitem').filter({ hasText: 'Photo with the bartender' });
  await expect(photo.getByText('Won by')).toBeVisible({ timeout: 8_000 });
  await expect(photo).toContainText('Red Squad');

  // Placement: Gray 1st (+3), Red 2nd (+2). Then undo takes back both rows at once.
  await page.getByText('Darts · 3/2/1').click();
  await page.getByRole('group', { name: '1st (+3)' }).getByText('Gray Squad').click();
  await page.getByRole('group', { name: '2nd (+2)' }).getByText('Red Squad').click();
  await submitAction(page, 'Save placement');
  await expect(toast).toHaveText('Darts: 1st Gray Squad, 2nd Red Squad');
  await expect(guest.getByRole('listitem', { name: /Red Squad: 4 points, your squad/ })).toBeVisible({ timeout: 8_000 });
  await expect(challenges.getByRole('listitem').filter({ hasText: 'Darts' })).toContainText('1st:Gray Squad');
  await submitAction(page, 'Undo last');
  await expect(toast).toHaveText('Undid +3 Gray Squad: 1st: Darts, +2 Red Squad: 2nd: Darts');
  const red = guest.getByRole('listitem', { name: /Red Squad: 2 points, your squad/ });
  await expect(red).toBeVisible({ timeout: 8_000 });
  await expect(guest.getByRole('listitem', { name: /Gray Squad: 0 points$/ })).toBeVisible();
  // The leader is 1st, and the other squad shows how far behind it is.
  await expect(red.getByText('Leading')).toBeVisible();
  await expect(guest.getByRole('listitem', { name: /Gray Squad: 0 points$/ }).getByText('2 behind')).toBeVisible();
  // The undone Darts rows leave the feed too: only the bartender award is listed.
  const feed = guest.getByRole('list', { name: 'Live feed' });
  await expect(feed.getByRole('listitem')).toHaveCount(1);
  await expect(feed).toContainText('+2Red Squad · Photo with the bartender');
  await expect(challenges.getByRole('listitem').filter({ hasText: 'Darts' })).toContainText('Open');
  await guest.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-history.png` });

  // Stop B: stop A moves to past stops on the guest phone.
  await page.getByText('Reveal next stop: Test Stop B').click();
  await submitAction(page, 'Yes, reveal the stop');
  await expect(guest.getByRole('heading', { name: 'Test Stop B' })).toBeVisible({ timeout: 8_000 });
  await expect(guest.getByText('Past stops')).toBeVisible();
  await expect(guest.getByText('Stop 2 / 2')).toBeVisible();
  const route = guest.getByRole('list', { name: 'Route' });
  await expect(route.getByRole('listitem', { name: 'Stop 1: done' })).toBeVisible();
  await expect(route.getByRole('listitem', { name: 'Stop 2: you are here' })).toBeVisible();
  await guest.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-stop.png` });
  // The lower half: challenge cards and the live feed.
  await guest.getByRole('list', { name: 'Live feed' }).scrollIntoViewIfNeeded();
  await guest.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-feed.png` });

  // A tie at the top blocks the final. A +1 tiebreaker clears it.
  // The bonus form keeps the squad and points after an award, and clears the note.
  await page.getByRole('group', { name: 'Squad' }).getByText('Gray Squad').click();
  await page.getByRole('group', { name: 'Points' }).getByText('+2').click();
  await submitAction(page, 'Give points');
  await expect(toast).toHaveText('+2 Gray Squad: Bonus');
  await submitAction(page, 'Locked');
  await expect(toast).toContainText('Red Squad and Gray Squad are tied at 2');
  await expect(page.getByRole('button', { name: 'Open', pressed: true })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Squad' }).getByRole('radio', { name: 'Gray Squad' })).toBeChecked();
  await expect(page.getByLabel('Note (optional)')).toHaveValue('');
  await page.getByRole('group', { name: 'Points' }).getByText('+1').click();
  await page.getByLabel('Note (optional)').fill('Tiebreaker');
  await submitAction(page, 'Give points');
  await expect(toast).toHaveText('+1 Gray Squad: Tiebreaker');
  await submitAction(page, 'Locked');
  // The winner banner is a status too, so match the toast by its text.
  await expect(page.getByRole('status').filter({ hasText: 'Crawl locked. The winner shows.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Locked', pressed: true })).toBeVisible();
  await expect(page.getByText('The crawl is final. Points are locked.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Give points' })).toHaveCount(0);
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-admin-final.png` });

  await expect(guest.getByText('Final: Gray Squad wins with 3 points!')).toBeVisible({ timeout: 8_000 });
  // Points are locked, so a challenge nobody took says Closed, not Open.
  await expect(guest.getByRole('list', { name: 'Anytime challenges' }).getByRole('listitem').filter({ hasText: 'Squad chant' })).toContainText('Closed');
  await guest.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-final.png` });

  // A final tapped too early can be reopened. Points stay.
  await submitAction(page, 'Open');
  // The winner banner is a status too, so match the toast by its text.
  await expect(page.getByRole('status').filter({ hasText: 'Crawl reopened.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Give points' })).toBeVisible();
  await expect(guest.getByText('Final: Gray Squad wins')).toHaveCount(0, { timeout: 8_000 });
  await expect(guest.getByRole('listitem', { name: /Gray Squad: 3 points$/ })).toBeVisible();
  await guest.context().close();
});

test('stops stay locked until the teams are revealed', async ({ page }) => {
  await signIn(page, 'Dorian Raboy');
  await page.goto('/admin/crawl');
  await expect(page.getByText('Set the crawl to Open first. Then you can reveal stops.')).toBeVisible();
  await expect(page.getByText('Reveal next stop: Test Stop A')).toHaveCount(0);

  await submitAction(page, 'Open');
  await expect(page.getByText('Reveal next stop: Test Stop A')).toBeVisible();
  await expect(page.getByText('Set the crawl to Open first.')).toHaveCount(0);
});

test('hiding the last stop takes it off guest phones', async ({ page }) => {
  await setTeamsRevealed(true);
  await signIn(page, 'Dorian Raboy');
  await page.goto('/admin/crawl');
  await page.getByText('Reveal next stop: Test Stop A').click();
  await submitAction(page, 'Yes, reveal the stop');
  await page.getByText('Hide last stop: Test Stop A').click();
  await submitAction(page, 'Yes, hide the stop');
  await expect(page.getByText('Reveal next stop: Test Stop A')).toBeVisible();
  await page.goto('/crawl');
  await expect(page.getByText('First stop revealed soon.')).toBeVisible();
});

test('reset crawl hides everything and zeroes the totals, but keeps bingo head starts and the blackout', async ({ page }) => {
  await setTeamsRevealed(true);
  await insertAward({ team_id: 'red', points: 2, source: 'bonus' });
  await insertAward({ team_id: 'gray', points: 3, source: 'bingo', note: 'Bingo 1st' });
  await insertAward({ team_id: 'red', points: 3, source: 'blackout', note: 'Bingo blackout' });
  await signIn(page, 'Dorian Raboy');
  await page.goto('/admin/crawl');
  await page.getByText('Reveal next stop: Test Stop A').click();
  await submitAction(page, 'Yes, reveal the stop');

  await page.getByText('Reset crawl').click();
  await submitAction(page, 'Yes, reset the crawl');
  await expect(page.getByText('Teams are hidden.')).toBeVisible();
  await expect(page.getByText('Test Stop A · Hidden')).toBeVisible();
  await expect(page.getByText('No awards to undo.')).toBeVisible();

  const red = page.getByRole('listitem').filter({ hasText: 'Alex Weirth, Dorian Raboy' });
  const gray = page.getByRole('listitem').filter({ hasText: 'Benjamin Burton, Chris Acosta' });
  // Red keeps only the blackout, gray only the 1st-line head start.
  await expect(red.getByText('3', { exact: true })).toBeVisible();
  await expect(gray.getByText('3', { exact: true })).toBeVisible();
});
