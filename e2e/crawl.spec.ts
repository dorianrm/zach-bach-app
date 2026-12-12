import { expect, test } from '@playwright/test';
import { teaser } from '../content/crawl';
import { awardChallenge, challengeAwards, insertAward, resetCrawl, resetPins, revealStop, setTeamsRevealed, undoChallengeAwards } from './db';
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

  const red = guest.getByRole('listitem', { name: /Red Team: 0 points, your team/ });
  await expect(red).toBeVisible({ timeout: 8_000 });
  // Rosters sit in the Teams card, the guest's own team first.
  await expect(guest.getByRole('list', { name: 'Teams' }).getByRole('listitem', { name: 'Red Team' })).toContainText('Alex Weirth, Dorian Raboy');
  await expect(guest.getByRole('listitem', { name: /Gray Team: 0 points$/ })).toBeVisible();
  // The scoreboard: no stop yet, both stops still hollow on the route.
  await expect(guest.getByRole('heading', { name: 'Bar crawl' })).toBeVisible();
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
  await expect(page.getByText('Last award: +1 Red Team: Bonus')).toBeVisible();
  await submitAction(page, 'Undo last');
  await expect(page.getByRole('status')).toHaveText('Undid +1 Red Team: Bonus');
  await expect(page.getByText('No awards to undo.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Undo last' })).toBeDisabled();

  const gray = page.getByRole('listitem').filter({ hasText: 'Gray Team' }).filter({ hasText: 'Point history' });
  await expect(gray.getByText('3', { exact: true })).toBeVisible();
  const red = page.getByRole('listitem').filter({ hasText: 'Red Team' }).filter({ hasText: 'Point history' });
  await expect(red.getByText('3', { exact: true })).toBeVisible();
});

test('a mock crawl runs end to end with a guest phone watching', async ({ page, browser }, testInfo) => {
  test.setTimeout(90_000);
  await setTeamsRevealed(true);
  const guest = await secondPhone(browser, testInfo);
  await signIn(guest, 'Alex Weirth');
  await guest.goto('/crawl');
  await expect(guest.getByText('First stop revealed soon.')).toBeVisible();
  await expect(guest.getByText('Team chant')).toBeVisible();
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

  // Award: pick the challenge, then tap the team.
  await page.getByText('Photo with the bartender · +2').click();
  await submitAction(page, '+2 Red Team');
  await expect(toast).toHaveText('+2 Red Team: Photo with the bartender');
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-admin.png` });
  // Each category has its own card. Alex is on Red, so Red's award says You.
  const challenges = guest.getByRole('list', { name: 'Bar games' });
  const photo = challenges.getByRole('listitem').filter({ hasText: 'Photo with the bartender' });
  await expect(photo).toContainText('✓ You', { timeout: 8_000 });

  // Placement: Gray 1st (+3), Red 2nd (+2). Then undo takes back both rows at once.
  await page.getByText('Darts · 3/2/1').click();
  await page.getByRole('group', { name: '1st (+3)' }).getByText('Gray Team').click();
  await page.getByRole('group', { name: '2nd (+2)' }).getByText('Red Team').click();
  await submitAction(page, 'Save placement');
  await expect(toast).toHaveText('Darts: 1st Gray Team, 2nd Red Team');
  await expect(guest.getByRole('listitem', { name: /Red Team: 4 points, your team/ })).toBeVisible({ timeout: 8_000 });
  await expect(challenges.getByRole('listitem').filter({ hasText: 'Darts' })).toContainText('1st Gray Team');
  await submitAction(page, 'Undo last');
  await expect(toast).toHaveText('Undid +3 Gray Team: 1st: Darts, +2 Red Team: 2nd: Darts');
  const red = guest.getByRole('listitem', { name: /Red Team: 2 points, your team/ });
  await expect(red).toBeVisible({ timeout: 8_000 });
  await expect(guest.getByRole('listitem', { name: /Gray Team: 0 points$/ })).toBeVisible();
  // The leader is 1st, and the other team shows how far behind it is.
  await expect(red.getByText('Leading')).toBeVisible();
  await expect(guest.getByRole('listitem', { name: /Gray Team: 0 points$/ }).getByText('2 behind')).toBeVisible();
  // The undone Darts rows leave the feed too: only the bartender award is listed.
  const feed = guest.getByRole('list', { name: 'Live feed' });
  await expect(feed.getByRole('listitem')).toHaveCount(1);
  await expect(feed).toContainText('+2Red Team · Photo with the bartender');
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
  // The bonus form keeps the team and points after an award, and clears the note.
  await page.getByRole('group', { name: 'Team' }).getByText('Gray Team').click();
  await page.getByRole('group', { name: 'Points' }).getByText('+2').click();
  await submitAction(page, 'Give points');
  await expect(toast).toHaveText('+2 Gray Team: Bonus');
  await submitAction(page, 'Locked');
  await expect(toast).toContainText('Red Team and Gray Team are tied at 2');
  await expect(page.getByRole('button', { name: 'Open', pressed: true })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Team' }).getByRole('radio', { name: 'Gray Team' })).toBeChecked();
  await expect(page.getByLabel('Note (optional)')).toHaveValue('');
  await page.getByRole('group', { name: 'Points' }).getByText('+1').click();
  await page.getByLabel('Note (optional)').fill('Tiebreaker');
  await submitAction(page, 'Give points');
  await expect(toast).toHaveText('+1 Gray Team: Tiebreaker');
  await submitAction(page, 'Locked');
  // The winner banner is a status too, so match the toast by its text.
  await expect(page.getByRole('status').filter({ hasText: 'Crawl locked. The winner shows.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Locked', pressed: true })).toBeVisible();
  await expect(page.getByText('The crawl is final. Points are locked.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Give points' })).toHaveCount(0);
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-admin-final.png` });

  await expect(guest.getByText('Final: Gray Team wins with 3 points!')).toBeVisible({ timeout: 8_000 });
  // Points are locked, so a challenge nobody took says Closed, not Open.
  await expect(guest.getByRole('list', { name: 'All night' }).getByRole('listitem').filter({ hasText: 'Team chant' })).toContainText('Closed');
  await guest.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-final.png` });

  // A final tapped too early can be reopened. Points stay.
  await submitAction(page, 'Open');
  // The winner banner is a status too, so match the toast by its text.
  await expect(page.getByRole('status').filter({ hasText: 'Crawl reopened.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Give points' })).toBeVisible();
  await expect(guest.getByText('Final: Gray Team wins')).toHaveCount(0, { timeout: 8_000 });
  await expect(guest.getByRole('listitem', { name: /Gray Team: 3 points$/ })).toBeVisible();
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

test('a first-to challenge goes to one team only, even with two taps at once, and undo frees it', { tag: '@one-device' }, async () => {
  for (let round = 0; round < 5; round++) {
    await resetCrawl();
    const [a, b] = await Promise.all([awardChallenge('any-first', 'red'), awardChallenge('any-first', 'gray')]);
    expect([a.status, b.status].sort()).toEqual(['ok', 'taken']);
    expect(await challengeAwards('any-first')).toHaveLength(1);
  }
  const [[team]] = await challengeAwards('any-first');
  expect((await awardChallenge('any-first', team)).status).toBe('taken');

  await undoChallengeAwards('any-first');
  expect(await awardChallenge('any-first', 'gray')).toMatchObject({ status: 'ok', given: 3, total: 3 });
});

test('a per-member challenge adds up to its cap for each team, and never past it', { tag: '@one-device' }, async () => {
  expect(await awardChallenge('b-drink', 'red', 2)).toMatchObject({ status: 'ok', given: 2, total: 2 });
  expect(await awardChallenge('b-drink', 'red', 2)).toMatchObject({ status: 'over_cap', total: 2 });
  expect(await awardChallenge('b-drink', 'red', 1)).toMatchObject({ status: 'ok', given: 1, total: 3 });
  expect(await awardChallenge('b-drink', 'red', 0)).toMatchObject({ status: 'bad_count' });
  // Each team has its own cap.
  expect(await awardChallenge('b-drink', 'gray', 3)).toMatchObject({ status: 'ok', total: 3 });

  // Two taps at once for the last member: one lands.
  await resetCrawl();
  await awardChallenge('b-drink', 'red', 2);
  const both = await Promise.all([awardChallenge('b-drink', 'red', 1), awardChallenge('b-drink', 'red', 1)]);
  expect(both.map((r) => r.status).sort()).toEqual(['ok', 'over_cap']);
  expect((await challengeAwards('b-drink')).reduce((n, [, p]) => n + p, 0)).toBe(3);
});

test('the award function refuses other kinds, so they keep their own paths', { tag: '@one-device' }, async () => {
  expect((await awardChallenge('a-photo', 'red')).status).toBe('wrong_kind');
  expect((await awardChallenge('a-darts', 'red')).status).toBe('wrong_kind');
  expect((await awardChallenge('no-such-id', 'red')).status).toBe('wrong_kind');
  expect(await challengeAwards('a-photo')).toEqual([]);
});

test('Dorian awards a first-to challenge once, and a per-member one up to its cap', async ({ page }, testInfo) => {
  await setTeamsRevealed(true);
  await revealStop('stop-b');
  await signIn(page, 'Dorian Raboy');
  await page.goto('/admin/crawl');
  const toast = page.getByRole('status');

  // First to: one tap gives the points. After that it shows who took it, with no buttons.
  await page.getByText('Stranger buys Zach a drink · First +3').click();
  await submitAction(page, '+3 Red Team');
  await expect(toast).toHaveText('+3 Red Team: Stranger buys Zach a drink');
  await page.getByText('Stranger buys Zach a drink · First +3').click();
  await expect(page.getByText('Taken by Red Team. Undo that award to free it.')).toBeVisible();
  await expect(page.getByRole('button', { name: '+3 Gray Team' })).toHaveCount(0);

  // Per member: each team row shows what it has, and only the counts still allowed.
  await page.getByText('House drink · +1 each, max 3').click();
  const row = (team: string) => page.getByRole('listitem', { name: team });
  await expect(row('Red Team')).toContainText('0 of 3');
  await submitAction(page, '+2 Red Team');
  await expect(toast).toHaveText('+2 Red Team: House drink (2 of 3)');
  await page.getByText('House drink · +1 each, max 3').click();
  await expect(row('Red Team')).toContainText('2 of 3');
  await expect(row('Red Team').getByRole('button')).toHaveCount(1);
  await expect(row('Gray Team').getByRole('button')).toHaveCount(3);
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-admin-per-member.png` });
  await submitAction(page, '+1 Red Team');
  await expect(toast).toHaveText('+1 Red Team: House drink (3 of 3)');
  await page.getByText('House drink · +1 each, max 3').click();
  await expect(row('Red Team')).toContainText('3 of 3');
  await expect(row('Red Team').getByRole('button')).toHaveCount(0);
  const rows = await challengeAwards('b-drink');
  expect(rows.every(([team]) => team === 'red')).toBe(true);
  expect(rows.map(([, points]) => points).sort()).toEqual([1, 2]);
});

test('Dorian undoes an older award from the recent list, and the newer ones stay', async ({ page }, testInfo) => {
  await setTeamsRevealed(true);
  await revealStop('stop-a');
  await insertAward({ team_id: 'gray', points: 3, source: 'bingo', note: 'Bingo 1st: Chris Acosta' });
  await signIn(page, 'Dorian Raboy');
  await page.goto('/admin/crawl');
  const toast = page.getByRole('status');

  // Oldest first: a placement, then a fixed award.
  await page.getByText('Darts · 3/2/1').click();
  await page.getByRole('group', { name: '1st (+3)' }).getByText('Gray Team').click();
  await page.getByRole('group', { name: '2nd (+2)' }).getByText('Red Team').click();
  await submitAction(page, 'Save placement');
  await expect(toast).toHaveText('Darts: 1st Gray Team, 2nd Red Team');
  await page.getByText('Photo with the bartender · +2').click();
  await submitAction(page, '+2 Red Team');
  await expect(toast).toHaveText('+2 Red Team: Photo with the bartender');

  // Newest first. The placement is one row, and bingo is not listed.
  const recent = page.getByRole('list', { name: 'Recent awards' }).getByRole('listitem');
  await expect(recent).toHaveCount(2);
  await expect(recent.nth(0)).toContainText('+2 Red Team: Photo with the bartender');
  await expect(recent.nth(1)).toContainText('+3 Gray Team: 1st: Darts, +2 Red Team: 2nd: Darts');

  // Two taps: Undo, then Yes. Keep backs out.
  await recent.nth(1).getByRole('button', { name: 'Undo', exact: true }).click();
  await recent.nth(1).getByRole('button', { name: 'Keep' }).click();
  await expect(recent).toHaveCount(2);
  await recent.nth(1).getByRole('button', { name: 'Undo', exact: true }).click();
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-admin-recent.png` });
  await submitAction(page, 'Yes, undo');
  await expect(toast).toHaveText('Undid +3 Gray Team: 1st: Darts, +2 Red Team: 2nd: Darts');

  await expect(recent).toHaveCount(1);
  await expect(recent.nth(0)).toContainText('Photo with the bartender');
  expect(await challengeAwards('a-darts')).toEqual([]);
  expect(await challengeAwards('a-photo')).toEqual([['red', 2]]);
  // Bingo's +3 and the bartender +2 stay.
  await expect(page.getByText('Last award: +2 Red Team: Photo with the bartender')).toBeVisible();
});

test('mid-crawl, the Crawl tab shows a podium, one card per category and what your team has', async ({ page }, testInfo) => {
  await setTeamsRevealed(true);
  await Promise.all([revealStop('stop-a'), revealStop('stop-b')]);
  await awardChallenge('b-drink', 'red', 2);
  await awardChallenge('any-first', 'gray');
  await signIn(page, 'Alex Weirth');
  await page.goto('/crawl');

  // Gray leads with 3, Red has 2. The podium names both, 1st first in the reading order.
  const podium = page.getByRole('region', { name: 'Standings' }).getByRole('listitem');
  await expect(podium).toHaveCount(2);
  await expect(podium.nth(0)).toHaveAccessibleName('Gray Team: 3 points');
  await expect(podium.nth(1)).toHaveAccessibleName('Red Team: 2 points, your team');
  await expect(podium.nth(1)).toContainText('You · 1 behind');
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-podium.png` });

  // The current stop (B) has a bar game and a drink, each in its own card.
  await expect(page.getByRole('list', { name: 'Bar games' }).first()).toContainText('Best toast');
  const drink = page.getByRole('list', { name: 'Drinks' }).getByRole('listitem').filter({ hasText: 'House drink' });
  await expect(drink).toContainText('2/3');
  await expect(drink).toContainText('+1 ea');
  const stranger = page.getByRole('list', { name: 'All night' }).getByRole('listitem').filter({ hasText: 'Stranger buys Zach a drink' });
  await expect(stranger).toContainText('1st +3');
  await expect(stranger).toContainText('Gray Team');
  await page.getByRole('list', { name: 'All night' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-stop.png` });
});
