import { expect, test, type Locator } from '@playwright/test';
import { anytime, stops } from '../content/crawl';
import { crawlRows } from '../lib/crawl-rows';
import { editRouteAsAdmin, guestTeam, insertAward, resetCrawl, resetPins, resetRouteAndTeams, revealStop, routeNow, setTeamsRevealed, teamAwards } from './db';
import { enter, secondPhone, signIn, submitAction } from './helpers';

// Route cards start folded: tap the header to open one.
const openCard = (card: Locator) => card.locator('summary').first().click();

// Crawl admin's Teams, Route and Scores tabs. Each test may edit the route or the rosters, so
// both go back to the fixtures before and after.
test.beforeEach(async ({ page }) => {
  await Promise.all([resetPins(), resetCrawl(), resetRouteAndTeams()]);
  await enter(page);
  await signIn(page, 'Dorian Raboy');
});
test.afterEach(async () => {
  await resetRouteAndTeams();
});

test('Teams: Dorian moves a player to another team and to no team, and points stay put', async ({ page, browser }, testInfo) => {
  await setTeamsRevealed(true);
  // The player's own phone has the Crawl tab open the whole time.
  const alex = await secondPhone(browser, testInfo);
  await signIn(alex, 'Alex Weirth');
  await alex.goto('/crawl');
  await expect(alex.getByRole('listitem', { name: /Red Team: 0 points, your team/ })).toBeVisible();

  await page.goto('/admin/crawl?tab=teams');
  const red = page.getByRole('listitem', { name: 'Red Team', exact: true });
  const gray = page.getByRole('listitem', { name: 'Gray Team', exact: true });

  await red.getByRole('listitem', { name: 'Alex Weirth' }).getByRole('button', { name: 'Move' }).click();
  await expect(page.getByRole('group', { name: 'Move Alex Weirth to' })).toBeVisible();
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-admin-move.png` });
  await submitAction(page, 'Gray Team');
  await expect(page.getByRole('status')).toHaveText('Alex Weirth moved to Gray Team.');
  await expect(gray.getByRole('listitem', { name: 'Alex Weirth' })).toBeVisible();
  await expect(red.getByRole('listitem', { name: 'Alex Weirth' })).toHaveCount(0);
  expect(await guestTeam('Alex Weirth')).toBe('gray');
  // The move reaches the open phone with the next poll, no reload.
  await expect(alex.getByRole('listitem', { name: /Gray Team: \d+ points, your team/ })).toBeVisible({ timeout: 8_000 });
  await expect(alex.getByRole('region', { name: 'Your team' }).getByRole('heading', { name: 'Gray Team' })).toBeVisible();
  await alex.context().close();

  // No team: the player shows under "No team", next to Pat.
  await gray.getByRole('listitem', { name: 'Alex Weirth' }).getByRole('button', { name: 'Move' }).click();
  await submitAction(page, 'No team');
  const none = page.getByRole('region', { name: 'No team' });
  await expect(none.getByRole('listitem', { name: 'Alex Weirth' })).toBeVisible();
  expect(await guestTeam('Alex Weirth')).toBeNull();

  // Back on a team from "No team".
  await none.getByRole('listitem', { name: 'Alex Weirth' }).getByRole('button', { name: 'Add to team' }).click();
  await submitAction(page, 'Red Team');
  expect(await guestTeam('Alex Weirth')).toBe('red');
});

test('Teams: the team rules card starts folded and shows the rules and notes when opened', { tag: '@one-device' }, async ({ page }) => {
  await page.goto('/admin/crawl?tab=teams');
  const rules = page.getByRole('group').filter({ hasText: 'Team rules' }).first();
  await expect(page.getByRole('list', { name: 'Team rules' })).toBeHidden();
  await rules.getByText('Team rules', { exact: true }).click();
  await expect(page.getByRole('list', { name: 'Team rules' }).getByRole('listitem')).toHaveCount(6);
  const notes = page.getByRole('list', { name: 'Team notes' });
  await expect(notes.getByRole('listitem')).toHaveCount(4);
  await expect(notes).toContainText('Rowdiest: Ben, Alex, Chiron');
  await expect(notes).toContainText('Introverts: Chris, Nic');
  await expect(notes).toContainText('Skips the crawl: Nic');
  await expect(notes).toContainText('Not drinking: Justus');
});

test('Teams: +/- points adds, and taking away needs a reason', async ({ page }) => {
  await setTeamsRevealed(true);
  await page.goto('/admin/crawl?tab=teams');
  const gray = page.getByRole('listitem', { name: 'Gray Team', exact: true });
  await gray.getByText('+/- points', { exact: true }).click();
  const form = gray.getByRole('form', { name: '+/- points for Gray Team' });

  await form.getByText('Take away', { exact: true }).click();
  await form.getByText('−3').click();
  await expect(form.getByLabel('Reason')).toBeVisible();
  await submitAction(page, 'Take 3 from Gray Team');
  await expect(page.getByRole('status')).toHaveText('Say why you take points away.');

  await form.getByLabel('Reason').fill('Skipped the walk');
  await submitAction(page, 'Take 3 from Gray Team');
  await expect(page.getByRole('status')).toHaveText('-3 Gray Team: Skipped the walk');

  // Other amount, added.
  await form.getByText('Add', { exact: true }).click();
  await form.getByLabel('Other amount').fill('7');
  await submitAction(page, 'Give points');
  await expect(page.getByRole('status')).toHaveText('+7 Gray Team: Bonus');
  expect(await teamAwards('gray')).toEqual([
    [-3, 'Skipped the walk'],
    [7, null],
  ]);
});

test('Route: Dorian adds a stop and a challenge, edits it, and deletes them', async ({ page }, testInfo) => {
  await page.goto('/admin/crawl?tab=route');
  const toast = page.getByRole('status');

  // New stop: last on the route, hidden.
  await page.getByText('+ Add stop').click();
  const newStop = page.getByRole('form', { name: 'New stop' });
  await newStop.getByLabel('Name').fill('Backup Bar');
  await submitAction(page, 'Add stop');
  await expect(toast).toHaveText('Give the stop an address, up to 120 characters.');
  await expect(newStop.getByLabel('Name')).toHaveValue('Backup Bar');
  await newStop.getByLabel('Address').fill('3 Main St, Portland, OR');
  await submitAction(page, 'Add stop');
  await expect(toast).toHaveText('Backup Bar added to the end of the route.');
  const backup = page.getByRole('region', { name: 'Backup Bar' });
  await expect(backup.getByText('3 · Hidden')).toBeVisible();

  // New challenge on it: head to head, with a checklist.
  await openCard(backup);
  await backup.getByText('+ Add challenge').click();
  const add = page.getByRole('form', { name: 'New challenge for Backup Bar' });
  await add.getByLabel('Title', { exact: true }).fill('Pinball');
  await add.getByLabel('Subtitle (optional)').fill('One player per team.');
  await add.getByText('Head to head 3/2/1').click();
  await expect(add.getByLabel('Points')).toHaveCount(0);
  await add.getByLabel(/Checklist/).fill('Ghost\nCherry');
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-crawl-admin-add-challenge.png` });
  await submitAction(page, 'Add to Backup Bar');
  await expect(toast).toHaveText('Pinball added.');
  const pinball = backup.getByRole('listitem', { name: 'Pinball' });
  await expect(pinball.getByText('Bar game · 3/2/1')).toBeVisible();

  // Edit: First to, 4 points, moved to Anytime.
  await pinball.getByText('Edit', { exact: true }).click();
  const edit = page.getByRole('form', { name: 'Edit Pinball' });
  await edit.getByLabel('Stop').selectOption('Anytime (all night)');
  await expect(edit.getByRole('group', { name: 'Type' })).toHaveCount(0);
  await edit.getByText('First team only').click();
  await edit.getByLabel('Points').fill('4');
  await submitAction(page, 'Save challenge');
  await expect(toast).toHaveText('Pinball saved.');
  const anytime = page.getByRole('region', { name: 'Anytime' });
  await openCard(anytime);
  await expect(anytime.getByRole('listitem', { name: 'Pinball' }).getByText('First +4')).toBeVisible();
  await expect(backup.getByRole('listitem', { name: 'Pinball' })).toHaveCount(0);

  // Delete the challenge, then the stop: two taps each.
  await anytime.getByRole('listitem', { name: 'Pinball' }).getByText('Edit', { exact: true }).click();
  await page.getByRole('button', { name: 'Delete challenge' }).click();
  await submitAction(page, 'Yes, delete challenge');
  await expect(toast).toHaveText('Pinball deleted. Points already given stay.');
  await backup.getByText('Edit stop').click();
  await page.getByRole('button', { name: 'Delete stop' }).click();
  await submitAction(page, 'Yes, delete stop');
  await expect(toast).toHaveText('Backup Bar deleted.');
  await expect(backup).toHaveCount(0);

  const route = await routeNow();
  expect(route.stops.map((st) => st.name)).toEqual(['Test Stop A', 'Test Stop B']);
  expect((route.removed as string[]).length).toBe(2);
});

test('Route: a stop turned off drops below the on stops, "Reveal next" skips it, and a revealed stop cannot be switched', async ({ page }) => {
  await setTeamsRevealed(true);
  await page.goto('/admin/crawl?tab=route');
  const toast = page.getByRole('status');

  await openCard(page.getByRole('region', { name: 'Test Stop A' }));
  await submitAction(page, 'Turn Test Stop A off');
  await expect(toast).toHaveText('Test Stop A turned off.');
  // Stop cards only: the Route notes card below them has an h4 too.
  await expect(page.locator('h4').filter({ hasNotText: 'Route notes' })).toHaveText(['Test Stop B', 'Test Stop A']);
  await expect(page.getByRole('region', { name: 'Test Stop A' })).toContainText('Off');
  await expect(page.getByRole('button', { name: 'Move Test Stop A down' })).toHaveCount(0);

  // Live: B is next, and revealing it skips the off A.
  await page.goto('/admin/crawl');
  await page.getByRole('button', { name: 'Reveal Test Stop B' }).click();
  await submitAction(page, 'Yes, reveal');
  await expect(page.getByRole('button', { name: /^Reveal / })).toHaveCount(0);

  // Revealed: no switch. Turn A back on, and it is next.
  await page.goto('/admin/crawl?tab=route');
  await expect(page.getByRole('button', { name: 'Turn Test Stop B off' })).toHaveCount(0);
  await openCard(page.getByRole('region', { name: 'Test Stop A' }));
  await submitAction(page, 'Turn Test Stop A on');
  await expect(toast).toHaveText('Test Stop A turned on.');
  await page.goto('/admin/crawl');
  await expect(page.getByRole('button', { name: 'Reveal Test Stop A' })).toBeVisible();
});

test('Route: a challenge turned off leaves guest phones, and one with points cannot be switched off', async ({ page }) => {
  await setTeamsRevealed(true);
  await revealStop('stop-a');
  await page.goto('/admin/crawl?tab=route');
  const toast = page.getByRole('status');
  await openCard(page.getByRole('region', { name: 'Test Stop A' }));

  await submitAction(page, 'Turn Photo with the bartender off');
  await expect(toast).toHaveText('Photo with the bartender turned off.');
  await expect(page.getByRole('listitem', { name: 'Photo with the bartender' })).toContainText('Off');
  expect(JSON.stringify(await (await page.request.get('/api/state')).json())).not.toContain('Photo with the bartender');

  await submitAction(page, 'Turn Photo with the bartender on');
  await expect(toast).toHaveText('Photo with the bartender turned on.');
  expect(JSON.stringify(await (await page.request.get('/api/state')).json())).toContain('Photo with the bartender');

  // Once a team has points on it, it stays on: those points would lose their row.
  await insertAward({ team_id: 'red', points: 2, source: 'challenge', challenge_id: 'a-photo', note: 'Photo with the bartender' });
  await page.goto('/admin/crawl?tab=route');
  await openCard(page.getByRole('region', { name: 'Test Stop A' }));
  await submitAction(page, 'Turn Photo with the bartender off');
  await expect(toast).toHaveText('Photo with the bartender already has points. Remove them on Scores, then turn it off.');
});

test('Route: an edit on a revealed stop reaches guests, and only hidden stops move or delete', async ({ page, browser }, testInfo) => {
  await setTeamsRevealed(true);
  await revealStop('stop-a');
  await page.goto('/admin/crawl?tab=route');
  const toast = page.getByRole('status');
  const a = page.getByRole('region', { name: 'Test Stop A' });
  const b = page.getByRole('region', { name: 'Test Stop B' });
  await openCard(a);
  await openCard(b);

  // Revealed: no arrows, and delete is refused.
  await expect(a.getByRole('button', { name: /Move Test Stop A/ })).toHaveCount(0);
  await a.getByText('Edit stop').click();
  await a.getByLabel('Name').fill('Test Stop A2');
  await submitAction(page, 'Save stop');
  await expect(toast).toHaveText('Test Stop A2 saved.');
  const renamed = page.getByRole('region', { name: 'Test Stop A2' });
  await renamed.getByText('Edit stop').click();
  await page.getByRole('button', { name: 'Delete stop' }).click();
  await submitAction(page, 'Yes, delete stop');
  await expect(toast).toHaveText('Test Stop A2 is revealed. Hide it on Live first.');

  // B can't move up past the revealed A. Add C, then move it above B.
  await expect(b.getByRole('button', { name: 'Move Test Stop B up' })).toBeDisabled();
  await page.getByText('+ Add stop').click();
  const newStop = page.getByRole('form', { name: 'New stop' });
  await newStop.getByLabel('Name').fill('Test Stop C');
  await newStop.getByLabel('Address').fill('3 Main St, Portland, OR');
  await submitAction(page, 'Add stop');
  await openCard(page.getByRole('region', { name: 'Test Stop C' }));
  await submitAction(page, 'Move Test Stop C up');
  await expect(toast).toHaveText('Test Stop C moved up.');
  expect((await routeNow()).stops.map((st) => [st.name, st.managed])).toEqual([
    ['Test Stop A2', true],
    ['Test Stop C', true],
    ['Test Stop B', true],
  ]);

  // A guest sees the new name on the revealed stop.
  const guest = await secondPhone(browser, testInfo);
  await signIn(guest, 'Alex Weirth');
  await guest.goto('/crawl');
  await expect(guest.getByRole('heading', { name: 'Test Stop A2' })).toBeVisible();
  await guest.context().close();
});

// The test database holds fixture guests, not the content ones, so this checks the route half.
// The roster half is the same writes by name (contentRosters, unit tested).
test('Live: Full reset puts the route back to content and clears the crawl', async ({ page }) => {
  await setTeamsRevealed(true);
  await revealStop('stop-a');
  await insertAward({ team_id: 'red', points: 2, source: 'bonus' });
  await editRouteAsAdmin({ id: 'added-stop', name: 'Added Stop' }, stops[0].id);

  await page.goto('/admin/crawl');
  await page.getByText('More: undo, +/- points, reset').click();
  await page.getByText('Full reset', { exact: true }).click();
  await submitAction(page, 'Yes, do a full reset');
  await expect(page.getByRole('status')).toHaveText('Full reset. Route and teams are back to the plan.');
  await expect(page.getByText('Teams are hidden.')).toBeVisible();

  const content = crawlRows(stops, anytime);
  const route = await routeNow();
  expect(route.removed).toBeNull();
  expect(route.stops).toEqual(
    content.stops.map((st) => ({
      name: st.name,
      managed: false,
      challenges: content.challenges.filter((c) => c.stop_id === st.id).map((c) => c.title),
    })),
  );
  expect(await teamAwards('red')).toEqual([]);
});
