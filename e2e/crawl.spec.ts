import { expect, test } from '@playwright/test';
import { teaser } from '../content/crawl';
import { awardChallenge, challengeAwards, insertAward, resetCrawl, resetPins, revealStop, setCrawlFinal, setTeamsRevealed, undoChallengeAwards } from './db';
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
  await expect(page.getByRole('heading', { name: 'How tonight works' })).toHaveCount(0);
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
  await expect(page.getByRole('button', { name: 'Hidden', pressed: true })).toBeVisible();
  // Rosters show to Dorian before the reveal, on the Teams tab.
  await page.getByRole('link', { name: 'Teams' }).click();
  const redRoster = page.getByRole('listitem', { name: 'Red Team', exact: true }).getByRole('list', { name: 'Players' });
  await expect(redRoster.getByRole('listitem')).toHaveText([/Alex Weirth/, /Dorian Raboy/]);
  await page.getByRole('link', { name: 'Live' }).click();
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
  // Before Stop 1: the guest's own team first, big, then how the night works.
  const mine = guest.getByRole('region', { name: 'Your team' });
  await expect(mine.getByRole('heading', { name: 'Red Team' })).toBeVisible();
  await expect(mine.getByRole('listitem')).toHaveText(['Alex Weirth', 'Dorian Raboy']);
  await expect(guest.getByRole('heading', { name: 'How tonight works' })).toBeVisible();
  // The other teams sit in their own card.
  await expect(guest.getByRole('heading', { name: 'Other teams' })).toBeVisible();
  await expect(guest.getByRole('list', { name: 'Teams' }).getByRole('listitem')).toHaveText([/Gray Team/]);
  await expect(guest.getByRole('listitem', { name: /Gray Team: 0 points$/ })).toBeVisible();
  // The crawl's times from the Plan tab. No route yet: not even the number of stops shows.
  await expect(guest.getByRole('heading', { name: 'Bar crawl' })).toBeVisible();
  await expect(guest.getByText('9:15 PM to ~1:00 AM')).toBeVisible();
  await expect(guest.getByRole('list', { name: 'Route' })).toHaveCount(0);
  await expect(guest.getByText('No points yet', { exact: true })).toBeVisible();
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
  // The newest rows are bingo, so undo offers the older bonus. Undo is folded under More.
  await page.getByText('More: undo, +/- points, reset').click();
  await expect(page.getByText('Last award: +1 Red Team: Bonus')).toBeVisible();
  await submitAction(page, 'Undo last');
  await expect(page.getByRole('status')).toHaveText('Undid +1 Red Team: Bonus');
  await expect(page.getByText('No awards to undo.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Undo last' })).toBeDisabled();

  await page.goto('/admin/crawl?tab=teams');
  const gray = page.getByRole('listitem', { name: 'Gray Team', exact: true });
  await expect(gray.getByText('3', { exact: true })).toBeVisible();
  const red = page.getByRole('listitem', { name: 'Red Team', exact: true });
  await expect(red.getByText('3', { exact: true })).toBeVisible();
});

test('a mock crawl runs end to end with a guest phone watching', async ({ page, browser }, testInfo) => {
  test.setTimeout(90_000);
  await setTeamsRevealed(true);
  const guest = await secondPhone(browser, testInfo);
  await signIn(guest, 'Alex Weirth');
  await guest.goto('/crawl');
  await expect(guest.getByRole('heading', { name: 'How tonight works' })).toBeVisible();
  // Upcoming stops never reach the browser, not even how many there are.
  const before = await (await guest.request.get('/api/state')).json();
  expect(JSON.stringify(before)).not.toContain('Test Stop');
  expect(before).not.toHaveProperty('totalStops');

  await signIn(page, 'Dorian Raboy');
  await page.goto('/admin/crawl');
  // Undo is folded under More. It stays open for the whole run.
  await page.getByText('More: undo, +/- points, reset').click();
  await expect(page.getByText('No awards to undo.')).toBeVisible();
  const toast = page.getByRole('status');

  // Reveal stop A: two taps.
  await page.getByRole('button', { name: 'Reveal Test Stop A' }).click();
  await submitAction(page, 'Yes, reveal');
  await expect(page.getByRole('button', { name: 'Reveal Test Stop B' })).toBeVisible();
  await expect(guest.getByRole('heading', { name: 'Test Stop A' })).toBeVisible({ timeout: 8_000 });
  const stop = guest.getByRole('region', { name: 'Current stop' });
  await expect(stop).toContainText('Now · Stop 1');
  await expect(stop).toContainText('A test bar with darts.');
  // The most one team can score here: Darts 1st (3) and the photo (2).
  await expect(stop).toContainText('Up to 5 pts');
  await expect(guest.getByRole('link', { name: '1 Main St, Portland, OR' })).toHaveAttribute('href', /maps\.google\.com/);
  await expect(guest.getByRole('list', { name: 'Route' }).getByRole('listitem', { name: 'Next stop: not revealed yet' })).toBeVisible();
  expect(JSON.stringify(await (await guest.request.get('/api/state')).json())).not.toContain('Test Stop B');

  // Award: pick the challenge, then tap the team.
  await page.getByRole('button', { name: /^Photo with the bartender/ }).click();
  await submitAction(page, '+2 Red Team');
  await expect(toast).toHaveText('+2 Red Team: Photo with the bartender');
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-admin.png` });
  // Head-to-head games and open points have their own lists. Alex is on Red, so Red's award
  // says Scored.
  const challenges = guest.getByRole('list', { name: 'Team vs team' });
  const open = guest.getByRole('list', { name: 'Open points here' });
  const photo = open.getByRole('listitem').filter({ hasText: 'Photo with the bartender' });
  await expect(photo).toContainText('Scored', { timeout: 8_000 });

  // Placement: Gray 1st (+3), Red 2nd (+2). Then undo takes back both rows at once.
  await page.getByRole('button', { name: /^Darts/ }).click();
  await page.getByRole('group', { name: '1st (+3)' }).getByText('Gray Team').click();
  await page.getByRole('group', { name: '2nd (+2)' }).getByText('Red Team').click();
  await submitAction(page, 'Save placement');
  await expect(toast).toHaveText('Darts: 1st Gray Team, 2nd Red Team');
  await expect(guest.getByRole('listitem', { name: /Red Team: 4 points, your team/ })).toBeVisible({ timeout: 8_000 });
  const darts = challenges.getByRole('listitem').filter({ hasText: 'Darts' }).first();
  const places = darts.getByRole('list', { name: 'Places' });
  await expect(places.getByRole('listitem', { name: '1st Gray Team' })).toBeVisible();
  await expect(places.getByRole('listitem', { name: '2nd Red Team' })).toBeVisible();
  await submitAction(page, 'Undo last');
  await expect(toast).toHaveText('Undid +3 Gray Team: 1st: Darts, +2 Red Team: 2nd: Darts');
  const red = guest.getByRole('listitem', { name: /Red Team: 2 points, your team/ });
  await expect(red).toBeVisible({ timeout: 8_000 });
  await expect(guest.getByRole('listitem', { name: /Gray Team: 0 points$/ })).toBeVisible();
  // The leader is first in the standings, with the crown.
  const standings = guest.getByRole('region', { name: 'Standings' });
  await expect(standings.getByRole('listitem').first()).toHaveAccessibleName('Red Team: 2 points, your team');
  await expect(standings).toContainText('Latest: +2 Red · Photo with the bartender');
  // The undone Darts rows leave the feed too: only the bartender award is listed.
  const feed = guest.getByRole('list', { name: 'Live feed' });
  await expect(feed.getByRole('listitem')).toHaveCount(1);
  await expect(feed).toContainText('+2Red Team · Photo with the bartender');
  await expect(darts).toContainText('3·2·1');
  await guest.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-history.png` });

  // Stop B: stop A moves to past stops on the guest phone.
  await page.getByRole('button', { name: 'Reveal Test Stop B' }).click();
  await submitAction(page, 'Yes, reveal');
  await expect(guest.getByRole('heading', { name: 'Test Stop B' })).toBeVisible({ timeout: 8_000 });
  await expect(guest.getByText('Past stops')).toBeVisible();
  await expect(guest.getByText('Stop 2', { exact: true })).toBeVisible();
  const route = guest.getByRole('list', { name: 'Route' });
  await expect(route.getByRole('listitem', { name: 'Stop 1: done' })).toBeVisible();
  await expect(route.getByRole('listitem', { name: 'Stop 2: you are here' })).toBeVisible();
  await guest.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-stop.png` });
  // The lower half: challenge cards and the live feed.
  await guest.getByRole('list', { name: 'Live feed' }).scrollIntoViewIfNeeded();
  await guest.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-feed.png` });

  // A tie at the top blocks the final. A +1 tiebreaker clears it.
  // The bonus form keeps the team and points after an award, and clears the note. It is folded
  // under More, opened above, and stays open after each save.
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
  // The recap is built from the revealed stops, so Reveal and Hide are gone too.
  await expect(page.getByText('The crawl is final. Stops are locked.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^(Reveal|Hide) / })).toHaveCount(0);
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-admin-final.png` });

  // Every phone switches to the recap: the winner first, no stop, no challenges left to do.
  const winner = guest.getByRole('region', { name: 'Winner' });
  await expect(winner).toContainText('Gray Team', { timeout: 8_000 });
  await expect(winner).toContainText('won by 1');
  await expect(guest.getByRole('region', { name: 'Current stop' })).toHaveCount(0);
  await expect(guest.getByRole('list', { name: 'Route' })).toHaveCount(0);
  await expect(guest.getByRole('list', { name: 'All night' })).toHaveCount(0);
  // The guest's own team card starts open, with where its points came from.
  const redCard = guest.getByRole('group', { name: 'Red Team: 2nd, 2 points, your team' });
  await expect(redCard.getByRole('region', { name: '1. Test Stop A' })).toContainText('Photo with the bartender');
  await guest.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-final.png` });

  // A final tapped too early can be reopened. Points stay.
  await submitAction(page, 'Open');
  // The winner banner is a status too, so match the toast by its text.
  await expect(page.getByRole('status').filter({ hasText: 'Crawl reopened.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Give points' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Hide / })).toBeVisible();
  await expect(guest.getByRole('region', { name: 'Winner' })).toHaveCount(0, { timeout: 8_000 });
  await expect(guest.getByRole('listitem', { name: /Gray Team: 3 points$/ })).toBeVisible();
  await guest.context().close();
});

test('stops stay locked until the teams are revealed', async ({ page }) => {
  await signIn(page, 'Dorian Raboy');
  await page.goto('/admin/crawl');
  await expect(page.getByText('Set the crawl to Open first. Then you can reveal stops.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reveal Test Stop A' })).toHaveCount(0);

  await submitAction(page, 'Open');
  await expect(page.getByRole('button', { name: 'Reveal Test Stop A' })).toBeVisible();
  await expect(page.getByText('Set the crawl to Open first.')).toHaveCount(0);
});

test('hiding the last stop takes it off guest phones', async ({ page }) => {
  await setTeamsRevealed(true);
  await signIn(page, 'Dorian Raboy');
  await page.goto('/admin/crawl');
  await page.getByRole('button', { name: 'Reveal Test Stop A' }).click();
  await submitAction(page, 'Yes, reveal');
  await page.getByRole('button', { name: 'Hide Test Stop A' }).click();
  await submitAction(page, 'Yes, hide');
  await expect(page.getByRole('button', { name: 'Reveal Test Stop A' })).toBeVisible();
  // With no stop left, the tab goes back to the after-dinner view.
  await page.goto('/crawl');
  await expect(page.getByRole('heading', { name: 'How tonight works' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Current stop' })).toHaveCount(0);
});

test('reset crawl hides everything and zeroes the totals, but keeps bingo head starts and the blackout', async ({ page }) => {
  await setTeamsRevealed(true);
  await insertAward({ team_id: 'red', points: 2, source: 'bonus' });
  await insertAward({ team_id: 'gray', points: 3, source: 'bingo', note: 'Bingo 1st' });
  await insertAward({ team_id: 'red', points: 3, source: 'blackout', note: 'Bingo blackout' });
  await signIn(page, 'Dorian Raboy');
  await page.goto('/admin/crawl');
  await page.getByRole('button', { name: 'Reveal Test Stop A' }).click();
  await submitAction(page, 'Yes, reveal');

  await page.getByText('More: undo, +/- points, reset').click();
  await page.getByText('Reset crawl', { exact: true }).click();
  await submitAction(page, 'Yes, reset the crawl');
  await expect(page.getByText('Teams are hidden.')).toBeVisible();
  await expect(page.getByText('Stop 0 of 2')).toBeVisible();
  await expect(page.getByText('No awards to undo.')).toBeVisible();

  await page.goto('/admin/crawl?tab=teams');
  const red = page.getByRole('listitem', { name: 'Red Team', exact: true });
  const gray = page.getByRole('listitem', { name: 'Gray Team', exact: true });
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
  // Anytime is folded while a stop is current.
  await page.getByText('Anytime (2)').click();
  await page.getByRole('button', { name: /^Stranger buys Zach a drink/ }).click();
  await submitAction(page, '+3 Red Team');
  await expect(toast).toHaveText('+3 Red Team: Stranger buys Zach a drink');
  await expect(page.getByRole('button', { name: /^Stranger buys Zach a drink/ })).toContainText('Taken by Red Team');
  await page.getByRole('button', { name: /^Stranger buys Zach a drink/ }).click();
  await expect(page.getByText('Taken by Red Team. Remove that award to free it.')).toBeVisible();
  await expect(page.getByRole('button', { name: '+3 Gray Team' })).toHaveCount(0);
  // The sheet covers the page, so close it before the next challenge.
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Per member: each team row shows what it has, and only the counts still allowed.
  await page.getByRole('button', { name: /^House drink/ }).click();
  const row = (team: string) => page.getByRole('listitem', { name: team, exact: true });
  await expect(row('Red Team')).toContainText('0 of 3');
  await submitAction(page, '+2 Red Team');
  await expect(toast).toHaveText('+2 Red Team: House drink (2 of 3)');
  await page.getByRole('button', { name: /^House drink/ }).click();
  await expect(row('Red Team')).toContainText('2 of 3');
  await expect(row('Red Team').getByRole('button')).toHaveCount(1);
  await expect(row('Gray Team').getByRole('button')).toHaveCount(3);
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-admin-per-member.png` });
  await submitAction(page, '+1 Red Team');
  await expect(toast).toHaveText('+1 Red Team: House drink (3 of 3)');
  await page.getByRole('button', { name: /^House drink/ }).click();
  await expect(row('Red Team')).toContainText('3 of 3');
  await expect(row('Red Team').getByRole('button')).toHaveCount(0);
  const rows = await challengeAwards('b-drink');
  expect(rows.every(([team]) => team === 'red')).toBe(true);
  expect(rows.map(([, points]) => points).sort()).toEqual([1, 2]);
});

test('on Scores, Dorian removes and gives points at an earlier stop, and bingo stays read-only', async ({ page }, testInfo) => {
  await setTeamsRevealed(true);
  await Promise.all([revealStop('stop-a'), revealStop('stop-b')]);
  const at = '2026-12-18T20:00:00Z';
  await insertAward({ team_id: 'gray', points: 3, source: 'placement', note: '1st: Darts', challenge_id: 'a-darts', created_at: at });
  await insertAward({ team_id: 'red', points: 2, source: 'placement', note: '2nd: Darts', challenge_id: 'a-darts', created_at: at });
  await insertAward({ team_id: 'red', points: 2, source: 'challenge', note: 'Photo with the bartender', challenge_id: 'a-photo' });
  await insertAward({ team_id: 'red', points: -1, source: 'bonus', note: 'Late to the bar' });
  await insertAward({ team_id: 'gray', points: 3, source: 'bingo', note: 'Bingo 1st: Chris Acosta' });
  await signIn(page, 'Dorian Raboy');
  await page.goto('/admin/crawl');
  const toast = page.getByRole('status');

  // Live shows only the current stop and Anytime, and points to Scores for the rest.
  await expect(page.getByRole('button', { name: /^Darts/ })).toHaveCount(0);
  await page.getByRole('link', { name: 'Earlier stops are on Scores' }).click();

  // Every award is in one list, newest first. The placement is one entry.
  const list = page.getByRole('list', { name: 'Points given' });
  const darts = list.getByRole('listitem', { name: '1st Gray Team +3, 2nd Red Team +2' });
  await expect(darts).toContainText('Darts · Test Stop A');
  await expect(list.getByRole('listitem', { name: '-1 Red Team: Late to the bar' })).toContainText('Bonus');
  // Newest first: the placement is dated Friday night, after the rows made just now.
  await expect(list.getByRole('listitem').first()).toHaveAccessibleName('1st Gray Team +3, 2nd Red Team +2');
  const bingo = page.getByRole('region', { name: 'Bingo' });
  await expect(bingo).toContainText('Gray Team +3');
  await expect(bingo.getByRole('button')).toHaveCount(0);
  // A chip narrows the list: Bonus shows only the bonus row.
  const show = page.getByRole('group', { name: 'Show' });
  await show.getByRole('button', { name: 'Bonus' }).click();
  await expect(list.getByRole('listitem')).toHaveCount(1);
  // Stops sit in one menu, so many bars still fit on one row.
  await show.getByRole('combobox', { name: 'Stop' }).selectOption({ label: 'Test Stop A' });
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await expect(show.getByRole('button', { name: 'Bonus' })).toHaveAttribute('aria-pressed', 'false');

  // Two taps: Remove, then Yes. Keep backs out.
  await darts.getByRole('button', { name: 'Remove' }).click();
  await darts.getByRole('button', { name: 'Keep' }).click();
  await darts.getByRole('button', { name: 'Remove' }).click();
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-admin-scores.png` });
  await submitAction(page, 'Yes, remove');
  await expect(toast).toHaveText('Undid +3 Gray Team: 1st: Darts, +2 Red Team: 2nd: Darts');
  await expect(darts).toHaveCount(0);
  expect(await challengeAwards('a-darts')).toEqual([]);

  // Enter it again the other way round, from the stop's own challenges.
  await page.getByText('Give points at Test Stop A').click();
  await page.getByRole('button', { name: /^Darts/ }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('group', { name: '1st (+3)' }).getByText('Red Team').click();
  await sheet.getByRole('group', { name: '2nd (+2)' }).getByText('Gray Team').click();
  await submitAction(page, 'Save placement');
  await expect(toast).toHaveText('Darts: 1st Red Team, 2nd Gray Team');
  await expect(list.getByRole('listitem', { name: '1st Red Team +3, 2nd Gray Team +2' })).toBeVisible();
  // A placed challenge takes no second placement, which would give 3/2/1 twice.
  await page.getByRole('button', { name: /^Darts/ }).click();
  await expect(sheet).toContainText('Placed. To change it, remove it on Scores, then enter it again.');
  await expect(sheet.getByRole('button', { name: 'Save placement' })).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Close' }).click();

  // Give an earlier-stop award to another team.
  await page.getByRole('button', { name: /^Photo with the bartender/ }).click();
  await submitAction(page, '+2 Gray Team');
  await expect(toast).toHaveText('+2 Gray Team: Photo with the bartender');
  await expect(list.getByRole('listitem', { name: '+2 Gray Team' })).toBeVisible();
  expect((await challengeAwards('a-photo')).sort()).toEqual([['gray', 2], ['red', 2]]);
});

test('on Scores, a placement whose challenge was deleted still removes whole', async ({ page }) => {
  await setTeamsRevealed(true);
  // Deleting a challenge sets challenge_id to null on its awards (migration 0005).
  const at = '2026-12-18T20:00:00Z';
  await insertAward({ team_id: 'gray', points: 3, source: 'placement', note: '1st: Pinball', created_at: at });
  await insertAward({ team_id: 'red', points: 2, source: 'placement', note: '2nd: Pinball', created_at: at });
  await signIn(page, 'Dorian Raboy');
  await page.goto('/admin/crawl');
  await page.getByRole('link', { name: 'Scores' }).click();

  const list = page.getByRole('list', { name: 'Points given' });
  const first = list.getByRole('listitem', { name: '+3 Gray Team: 1st: Pinball' });
  await first.getByRole('button', { name: 'Remove' }).click();
  await submitAction(page, 'Yes, remove');
  await expect(page.getByRole('status')).toHaveText('Undid +3 Gray Team: 1st: Pinball, +2 Red Team: 2nd: Pinball');
  await expect(page.getByText('No points yet.')).toBeVisible();
});

test('mid-crawl, the Crawl tab shows standings bars, the stop lists and what your team has', async ({ page }, testInfo) => {
  await setTeamsRevealed(true);
  await Promise.all([revealStop('stop-a'), revealStop('stop-b')]);
  await awardChallenge('b-drink', 'red', 2);
  await awardChallenge('any-first', 'gray');
  await insertAward({ team_id: 'gray', points: 3, source: 'placement', note: 'Darts', challenge_id: 'a-darts' });
  await signIn(page, 'Alex Weirth');
  await page.goto('/crawl');

  // Gray leads with 6, Red has 2. One bar per team, the leader first.
  const bars = page.getByRole('region', { name: 'Standings' }).getByRole('listitem');
  await expect(bars).toHaveCount(2);
  await expect(bars.nth(0)).toHaveAccessibleName('Gray Team: 6 points');
  await expect(bars.nth(1)).toHaveAccessibleName('Red Team: 2 points, your team');
  await expect(bars.nth(1)).toContainText('You');
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-standings.png` });

  // The current stop (B) has no head-to-head game, so only the open points list shows.
  await expect(page.getByRole('list', { name: 'Team vs team' })).toHaveCount(0);
  const open = page.getByRole('list', { name: 'Open points here' });
  await expect(open).toContainText('Best toast');
  const drink = open.getByRole('listitem').filter({ hasText: 'House drink' });
  await expect(drink).toContainText('2/3');
  await expect(drink).toContainText('+1 ea');
  // A bounty another team took is struck through, with who took it.
  const stranger = page.getByRole('list', { name: 'All night' }).getByRole('listitem').filter({ hasText: 'Stranger buys Zach a drink' });
  await expect(stranger).toContainText('+3');
  await expect(stranger).toContainText('Gray');
  await page.getByRole('list', { name: 'All night' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-stop.png` });

  // Past stops are folded. Opened, each challenge lists who scored it.
  await page.getByText('Past stops').click();
  const pastA = page.getByRole('region', { name: 'Test Stop A' });
  await expect(pastA.getByRole('list', { name: 'Darts points' })).toHaveText(['Gray+3']);
  await expect(pastA.getByRole('listitem').filter({ hasText: 'Photo with the bartender' })).toContainText('No points');
  await pastA.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-past.png` });
});

test('after Locked, the Crawl tab shows the recap: winner, race, numbers, awards and team cards', async ({ page }, testInfo) => {
  await setTeamsRevealed(true);
  // A bingo head start at dinner, then Red leads after Stop A and Gray takes Stop B.
  await insertAward({ team_id: 'red', points: 3, source: 'bingo', note: 'Bingo 1st: Alex Weirth', created_at: '2026-12-18T03:00:00Z' });
  await revealStop('stop-a');
  await insertAward({ team_id: 'red', points: 3, source: 'placement', note: '1st: Darts', challenge_id: 'a-darts' });
  await insertAward({ team_id: 'gray', points: 2, source: 'placement', note: '2nd: Darts', challenge_id: 'a-darts' });
  await insertAward({ team_id: 'red', points: 2, source: 'challenge', note: 'Photo with the bartender', challenge_id: 'a-photo' });
  // Award times come from the database clock and the reveal time from this one: a gap keeps
  // the order clear.
  await new Promise((r) => setTimeout(r, 1100));
  await revealStop('stop-b');
  await new Promise((r) => setTimeout(r, 1100));
  await insertAward({ team_id: 'gray', points: 3, source: 'challenge', note: 'Best toast', challenge_id: 'b-toast' });
  await awardChallenge('b-drink', 'gray', 3);
  await awardChallenge('b-drink', 'red', 1);
  // No stop of its own: it counts at Stop B, current when it was given.
  await awardChallenge('any-first', 'gray');
  await setCrawlFinal(true);
  await signIn(page, 'Alex Weirth');
  await page.goto('/crawl');

  await expect(page.getByText('Final · 2 stops')).toBeVisible();
  const winner = page.getByRole('region', { name: 'Winner' });
  await expect(winner.getByRole('heading', { name: 'Gray Team' })).toBeVisible();
  await expect(winner).toContainText('11points · won by 2');
  await expect(winner.getByRole('list', { name: 'Winning team' }).getByRole('listitem')).toHaveText(['Benjamin Burton', 'Chris Acosta', 'Zach Luis']);
  // The podium puts 1st in the middle: 2nd on the left.
  const podium = page.getByRole('region', { name: 'Final standings' }).getByRole('listitem');
  await expect(podium.nth(0)).toHaveAccessibleName('2nd: Red Team, 9 points, your team');
  await expect(podium.nth(1)).toHaveAccessibleName('1st: Gray Team, 11 points');
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-recap.png` });

  await expect(page.getByRole('img', { name: /Points after each stop/ })).toBeVisible();
  await expect(page.getByText('1 lead change. Gray took the lead for good at Test Stop B.')).toBeVisible();
  const numbers = page.getByRole('region', { name: 'The night in numbers' });
  await expect(numbers.getByRole('listitem')).toHaveText(['20points scored', '5challenges played', '4drink rounds done', '1head-to-head games']);

  const awards = page.getByRole('region', { name: 'Awards' }).getByRole('listitem').filter({ has: page.getByRole('list', { name: 'Won by' }) });
  await expect(awards).toHaveText([
    /Head-to-head kings1 win of 1 gameRed/,
    /Best stop\+9 at Test Stop BGray/,
    /ComebackLast after Test Stop A, 1st at the endGray/,
    /Thirstiest3 drink roundsGray/,
    /Bounty hunters1 of 1 bountyGray/,
  ]);
  await page.getByRole('region', { name: 'Awards' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-recap-awards.png` });

  // The guest's own card is open: points by kind, then by where they came from.
  const red = page.getByRole('group', { name: 'Red Team: 2nd, 9 points, your team' });
  await expect(red.getByRole('list', { name: 'Points by kind' }).getByRole('listitem')).toHaveText(['■ Team vs team 3', '■ Open 3', '■ Bingo 3']);
  await expect(red.getByRole('heading', { level: 3 })).toHaveText(['Bingo head start+3', '1. Test Stop A+5', '2. Test Stop B+1']);
  await expect(red.getByRole('region', { name: '2. Test Stop B' })).toContainText('House drink· 1 of 3');
  // Another team's card opens with a tap.
  const gray = page.getByRole('group', { name: 'Gray Team: 1st, 11 points' });
  await expect(gray.getByRole('region', { name: 'All night' })).toBeHidden();
  await gray.getByText('Gray Team', { exact: true }).click();
  await expect(gray.getByRole('region', { name: 'All night' })).toContainText('Stranger buys Zach a drinkBounty+3');
  await gray.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-recap-teams.png` });
});

test('hunt ticks stay on the phone after a reload, and never reach the server', async ({ page }, testInfo) => {
  await setTeamsRevealed(true);
  await revealStop('stop-a');
  await signIn(page, 'Alex Weirth');
  await page.goto('/crawl');

  const darts = page.getByRole('list', { name: 'Team vs team' }).getByRole('listitem').filter({ hasText: 'Darts' }).first();
  await expect(darts).toContainText('0/2');
  await darts.getByLabel('Shamrock').check();
  await expect(darts).toContainText('1/2');
  await page.reload();
  await expect(darts.getByLabel('Shamrock')).toBeChecked();
  await expect(darts.getByLabel('Celtic knot')).not.toBeChecked();
  await expect(darts).toContainText('1/2');
  await darts.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-hunt.png` });
  // Ticks are not points: Dorian scores what the team shows him.
  await expect(page.getByRole('listitem', { name: 'Red Team: 0 points, your team' })).toBeVisible();
});

test('a guest with no team sees every team after the reveal, and no team card', { tag: '@one-device' }, async ({ page }) => {
  await setTeamsRevealed(true);
  await signIn(page, 'Pat Quinn');
  await page.goto('/crawl');
  await expect(page.getByRole('heading', { name: 'How tonight works' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Your team' })).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Teams' }).getByRole('listitem')).toHaveText([/Red Team/, /Gray Team/]);
});
