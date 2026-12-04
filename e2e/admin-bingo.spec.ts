import { expect, test } from '@playwright/test';
import {
  bingoAwards,
  bingoCardCount,
  blackoutAwards,
  blackoutHolder,
  claimBingoBlackout,
  claimBingoPlace,
  giveFullCard,
  giveEmptyCard,
  giveFullLine,
  markTiles,
  removeBingoBlackout,
  resetBingo,
  resetCrawl,
  resetPins,
  setBingoMode,
  setCrawlFinal,
  unmarkTile,
} from './db';
import { enter, secondPhone, signIn, submitAction } from './helpers';

test.beforeEach(async ({ page }) => {
  await Promise.all([resetPins(), resetCrawl(), resetBingo()]);
  await enter(page);
});

// Other files visit /bingo without a reset, so a test that hides or locks bingo opens it again.
test.afterEach(() => setBingoMode('open'));

test('Dorian opens, locks and hides bingo from the phone', async ({ page, browser }, testInfo) => {
  await setBingoMode('hidden');
  const guest = await secondPhone(browser, testInfo);
  await signIn(guest, 'Alex Weirth');
  await guest.goto('/bingo');
  await expect(guest.getByText('Bingo opens at Friday dinner.')).toBeVisible();

  await signIn(page, 'Dorian Raboy');
  await page.goto('/admin/bingo');
  await expect(page.getByText('Bingo is hidden. Guests see "Bingo opens at Friday dinner."')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hidden', pressed: true })).toBeVisible();
  // One row on a phone: the three choices share a line, so the player board starts high.
  const tops = await Promise.all(['Hidden', 'Open', 'Locked'].map(async (n) => (await page.getByRole('button', { name: n, exact: true }).boundingBox())!.y));
  expect(new Set(tops).size).toBe(1);
  await submitAction(page, 'Open');
  await expect(page.getByRole('button', { name: 'Open', pressed: true })).toBeVisible();
  await expect(page.getByText('Bingo is open. Guests mark their cards.')).toBeVisible();
  // The guest's phone shows the card on its next poll, without a reload.
  const guestTiles = guest.getByRole('list', { name: 'Your bingo card' }).getByRole('button');
  await expect(guestTiles).toHaveCount(24);
  await expect(guestTiles.first()).toBeEnabled();

  await submitAction(page, 'Locked');
  await expect(page.getByRole('button', { name: 'Locked', pressed: true })).toBeVisible();
  await expect(page.getByText('Bingo is locked. Cards and winners stay up, no marks change.')).toBeVisible();
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-bingo-admin-switch.png` });
  await expect(guest.getByText('Bingo is over. Cards are locked.')).toBeVisible();
  await expect(guestTiles.first()).toBeDisabled();

  await submitAction(page, 'Hidden');
  await expect(page.getByText('Bingo is hidden. Guests see "Bingo opens at Friday dinner."')).toBeVisible();
  await expect(guest.getByText('Bingo opens at Friday dinner.')).toBeVisible();
  await expect(guest.getByRole('list', { name: 'Your bingo card' })).toHaveCount(0);
  await guest.context().close();
});

test('Dorian sees every player, and removing a wrong win moves the places below up', async ({ page }, testInfo) => {
  for (const name of ['Alex Weirth', 'Benjamin Burton', 'Chris Acosta']) {
    await giveFullLine(name);
    await claimBingoPlace(name);
  }

  await signIn(page, 'Dorian Raboy');
  await page.goto('/more');
  await page.getByRole('link', { name: 'Bingo admin' }).click();
  const players = page.getByRole('list', { name: 'Players' }).getByRole('listitem');
  // Winners first, then everyone else by name. Every guest plays.
  await expect(players).toHaveCount(6);
  await expect(players.nth(0)).toContainText('Alex Weirth1st');
  await expect(players.nth(1)).toContainText('Benjamin Burton2nd');
  await expect(players.nth(2)).toContainText('Chris Acosta3rd');
  await expect(players.nth(0)).toContainText('5 of 24 marked');
  await expect(players.nth(3)).toContainText('Dorian RaboyNo card yet');
  await expect(players.nth(4)).toContainText('Pat QuinnNo card yet');
  await expect(players.nth(5)).toContainText('Zach LuisNo card yet');
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-admin-bingo.png` });

  const ben = players.filter({ has: page.getByText('Benjamin Burton', { exact: true }) });
  await ben.getByText('Change place').click();
  await expect(ben.getByLabel(/^2nd/)).toBeChecked();
  await ben.locator('label', { hasText: 'None' }).click();
  await expect(ben).toContainText(
    "Takes back 2nd and its points, and clears Benjamin Burton's marks. Chris Acosta moves up to 2nd.",
  );
  await submitAction(page, 'Save');
  // The answer shows where Dorian tapped, and the panel is closed.
  await expect(ben.getByRole('status')).toHaveText(
    "Removed Benjamin Burton's 2nd. Points taken back, card cleared. Chris Acosta is 2nd. Everyone sees it now.",
  );
  await expect(page.getByRole('button', { name: 'Save' })).toBeHidden();
  await expect(ben).toContainText('0 of 24 marked');
  await expect(ben.getByText('2nd', { exact: true })).toHaveCount(0);
  // Chris moves up from 3rd to 2nd, and his team's points move with him. Alex keeps 1st.
  const chris = players.filter({ has: page.getByText('Chris Acosta', { exact: true }) });
  await expect(chris.getByText('2nd', { exact: true })).toBeVisible();
  expect(await bingoAwards()).toEqual([
    { team_id: 'red', points: 3, note: 'Bingo 1st: Alex Weirth' },
    { team_id: 'gray', points: 2, note: 'Bingo 2nd: Chris Acosta' },
  ]);
  // 3rd is free now, so the next confirm gets it.
  await giveFullLine('Dorian Raboy');
  expect(await claimBingoPlace('Dorian Raboy')).toBe(3);
});

// Taking back one blackout while another guest's is confirmed at the same moment. Whatever
// order they land in, the live +3 belongs to whoever holds the blackout, and to no one else.
test('a blackout taken back at the same moment as a confirm keeps one +3, for the holder', { tag: '@one-device' }, async () => {
  for (let round = 0; round < 10; round++) {
    await resetBingo();
    await Promise.all([giveFullCard('Alex Weirth'), giveFullCard('Chris Acosta')]);
    expect(await claimBingoBlackout('Alex Weirth')).toBe(true);
    await Promise.all([removeBingoBlackout('Alex Weirth'), claimBingoBlackout('Chris Acosta')]);
    const holder = await blackoutHolder();
    const awards = await blackoutAwards();
    expect(awards.map((a) => a.note)).toEqual(holder ? [`Bingo blackout: ${holder}`] : []);
    expect(holder).not.toBe('Alex Weirth');
  }
});

// Bingo places and the blackout are crawl points. Once the crawl is Locked, the winner on the
// Crawl tab must not change, so no bingo action gives or takes points.
test('bingo cannot change points after the crawl is Locked', async ({ page }) => {
  await giveFullLine('Alex Weirth');
  await giveFullCard('Chris Acosta');
  await setCrawlFinal(true);

  await signIn(page, 'Dorian Raboy');
  await page.goto('/admin/bingo');
  const players = page.getByRole('list', { name: 'Players' }).locator(':scope > li');
  const row = (name: string) => players.filter({ has: page.getByText(name, { exact: true }) });
  const locked = 'The crawl is final. Points are locked.';

  await row('Alex Weirth').getByText('Confirm bingo').click();
  await submitAction(page, 'Yes, give Alex Weirth 1st');
  await expect(page.getByRole('status').filter({ hasText: locked })).toHaveCount(1);
  await row('Chris Acosta').getByText('Confirm blackout').click();
  await submitAction(page, 'Yes, give Chris Acosta the blackout');
  // Its own message under the blackout confirm, so there are two now.
  await expect(page.getByRole('status').filter({ hasText: locked })).toHaveCount(2);
  expect(await bingoAwards()).toEqual([]);
  expect(await blackoutAwards()).toEqual([]);
});

test('Dorian checks a line on the card, then confirms it or clears it', async ({ page, browser }, testInfo) => {
  await giveFullLine('Alex Weirth');
  await giveFullLine('Chris Acosta');
  await giveFullLine('Benjamin Burton');
  const alex = await secondPhone(browser, testInfo);
  await signIn(alex, 'Alex Weirth');
  await alex.goto('/bingo');
  await expect(alex.getByText('Bingo! Find Dorian to check your card.')).toBeVisible();
  const chris = await secondPhone(browser, testInfo);
  await signIn(chris, 'Chris Acosta');
  await chris.goto('/bingo');
  await expect(chris.getByText('Bingo! Find Dorian to check your card.')).toBeVisible();

  await signIn(page, 'Dorian Raboy');
  await page.goto('/admin/bingo');
  await expect(page.getByRole('status', { name: 'Lines to check' })).toHaveText('3 lines to check.');
  // Lines to check come first, each with its card.
  const players = page.getByRole('list', { name: 'Players' }).locator(':scope > li');
  const row = (name: string) => players.filter({ has: page.getByText(name, { exact: true }) });
  for (const i of [0, 1, 2]) await expect(players.nth(i)).toContainText('Check line');
  await expect(players.nth(3)).toContainText('Dorian RaboyNo card yet');
  // The card as the guest sees it: the top row and the free center are marked.
  const alexCard = page.getByRole('list', { name: "Alex Weirth's card", exact: true });
  await expect(alexCard.getByRole('listitem')).toHaveCount(25);
  await expect(alexCard.locator('[data-marked]')).toHaveCount(6);
  // The line to check is outlined: the 5 tiles of the top row.
  await expect(alexCard.locator('[data-line]')).toHaveCount(5);
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-admin-bingo-waiting.png` });
  // Confirm and Not a bingo under the card, centered so the tab bar does not cover them.
  await row('Alex Weirth').getByText('Not a bingo', { exact: true }).evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-admin-bingo-buttons.png` });

  // Confirm: 1st, points, and Alex's phone shows it without a reload.
  await row('Alex Weirth').getByText('Confirm bingo').click();
  await submitAction(page, 'Yes, give Alex Weirth 1st');
  await expect(page.getByRole('status').filter({ hasText: 'Alex' })).toHaveText('Alex Weirth is 1st. Everyone sees it now.');
  await expect(alexCard).toHaveCount(0);
  await expect(players.filter({ has: page.getByText('Alex Weirth', { exact: true }) }).getByText('1st', { exact: true })).toBeVisible();
  await expect(page.getByRole('status', { name: 'Lines to check' })).toHaveText('2 lines to check.');
  await expect(alex.getByText('Bingo! You got 1st.')).toBeVisible({ timeout: 8_000 });
  expect(await bingoAwards()).toEqual([{ team_id: 'red', points: 3, note: 'Bingo 1st: Alex Weirth' }]);

  // Not a bingo: Chris's marks are cleared and Chris leaves the list.
  await row('Chris Acosta').getByText('Not a bingo', { exact: true }).click();
  await submitAction(page, "Yes, clear Chris Acosta's card");
  await expect(page.getByRole('status').filter({ hasText: 'Chris' })).toHaveText("Cleared Chris Acosta's card. Not a bingo.");
  await expect(page.getByRole('list', { name: "Chris Acosta's card", exact: true })).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Players' }).getByRole('listitem').filter({ has: page.getByText('Chris Acosta', { exact: true }) })).toContainText('0 of 24 marked');
  // Chris's open phone drops the marks and the "Find Dorian" line on its next poll, without a reload.
  await expect(chris.getByText('Bingo! Find Dorian to check your card.')).toHaveCount(0, { timeout: 8_000 });
  await expect(chris.getByRole('list', { name: 'Your bingo card' }).getByRole('button', { pressed: true })).toHaveCount(0);

  // Ben unmarks a tile after the page loaded: the confirm gives nothing.
  await unmarkTile('Benjamin Burton', 0);
  await row('Benjamin Burton').getByText('Confirm bingo').click();
  await submitAction(page, 'Yes, give Benjamin Burton 2nd');
  await expect(page.getByRole('status').filter({ hasText: 'Benjamin' })).toHaveText('Benjamin Burton has no line anymore. Nothing given.');
  expect(await bingoAwards()).toHaveLength(1);
  await alex.context().close();
  await chris.context().close();
});

test("Zach's card shows his own tiles when Dorian checks it", { tag: '@one-device' }, async ({ page }) => {
  await giveFullLine('Zach Luis');
  await signIn(page, 'Dorian Raboy');
  await page.goto('/admin/bingo');
  const zachCard = page.getByRole('list', { name: "Zach Luis's card", exact: true });
  await expect(zachCard.getByRole('listitem')).toHaveCount(25);
  await expect(zachCard).toContainText('Hug someone from every team');
  await expect(zachCard).not.toContainText('Give Zach a hug');
});

test('cards to check are listed in the order guests called bingo', { tag: '@one-device' }, async ({ page }) => {
  const topRow = [0, 1, 2, 3, 4];
  for (const name of ['Chris Acosta', 'Alex Weirth', 'Benjamin Burton']) {
    await giveEmptyCard(name);
    await markTiles(name, topRow);
  }

  await signIn(page, 'Dorian Raboy');
  await page.goto('/admin/bingo');
  const players = page.getByRole('list', { name: 'Players' }).locator(':scope > li');
  // Call order, not name order.
  await expect(players.nth(0)).toContainText('Chris Acosta');
  await expect(players.nth(1)).toContainText('Alex Weirth');
  await expect(players.nth(2)).toContainText('Benjamin Burton');

  // Chris breaks the line and finishes it again: a new call, at the back.
  await unmarkTile('Chris Acosta', 0);
  await markTiles('Chris Acosta', [0]);
  await page.reload();
  await expect(players.nth(0)).toContainText('Alex Weirth');
  await expect(players.nth(1)).toContainText('Benjamin Burton');
  await expect(players.nth(2)).toContainText('Chris Acosta');
  for (const i of [0, 1, 2]) await expect(players.nth(i)).toContainText('Check line');
});

test('Dorian gives places by hand, and a taken place moves in one step', async ({ page }, testInfo) => {
  await giveFullLine('Alex Weirth');
  await claimBingoPlace('Alex Weirth');

  await signIn(page, 'Dorian Raboy');
  await page.goto('/admin/bingo');
  const players = page.getByRole('list', { name: 'Players' }).locator(':scope > li');
  const row = (name: string) => players.filter({ has: page.getByText(name, { exact: true }) });

  // Ben has no card and no line (a dead phone): he still gets 1st, and Alex loses it.
  await row('Benjamin Burton').getByText('Change place').click();
  await expect(row('Benjamin Burton').getByLabel('None')).toBeChecked();
  await expect(row('Benjamin Burton').getByLabel(/^1st/)).toHaveAccessibleName('1st Alex');
  await row('Benjamin Burton').locator('label', { hasText: /^1st/ }).click();
  await expect(row('Benjamin Burton')).toContainText(
    "Gives 1st and the team's head start. Alex Weirth loses it and its points, and keeps their card.",
  );
  // Centered, so the fixed tab bar does not cover Save in the shot.
  await row('Benjamin Burton').getByRole('button', { name: 'Save' }).evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-admin-bingo-change-place.png` });
  await submitAction(page, 'Save');
  await expect(row('Benjamin Burton').getByRole('status').filter({ hasText: 'Benjamin' })).toHaveText(
    'Benjamin Burton is 1st. Alex Weirth lost it. Everyone sees it now.',
  );
  await expect(row('Benjamin Burton').getByText('1st', { exact: true })).toBeVisible();
  // Alex keeps the card, so the line waits for a check again.
  await expect(row('Alex Weirth')).toContainText('Check line');
  expect(await bingoAwards()).toEqual([{ team_id: 'gray', points: 3, note: 'Bingo 1st: Benjamin Burton' }]);

  // 3rd by hand while 2nd is free: the next confirm still gets 2nd.
  await row('Chris Acosta').getByText('Change place').click();
  await row('Chris Acosta').locator('label', { hasText: /^3rd/ }).click();
  await submitAction(page, 'Save');
  await expect(row('Chris Acosta').getByRole('status').filter({ hasText: 'Chris' })).toHaveText(
    'Chris Acosta is 3rd. Everyone sees it now.',
  );
  await row('Alex Weirth').getByText('Confirm bingo').click();
  await submitAction(page, 'Yes, give Alex Weirth 2nd');
  await expect(page.getByRole('status', { name: 'Lines to check' })).toHaveText('All three places are given.');

  // Ben moves from 1st to 2nd: Alex loses 2nd, and 1st is free again.
  await row('Benjamin Burton').getByText('Change place').click();
  await expect(row('Benjamin Burton').getByLabel(/^1st/)).toBeChecked();
  await row('Benjamin Burton').locator('label', { hasText: /^2nd/ }).click();
  await submitAction(page, 'Save');
  await expect(row('Benjamin Burton').getByRole('status').filter({ hasText: 'Benjamin' })).toHaveText(
    'Benjamin Burton is 2nd. Alex Weirth lost it. Everyone sees it now.',
  );
  expect(await bingoAwards()).toEqual([
    { team_id: 'gray', points: 2, note: 'Bingo 2nd: Benjamin Burton' },
    { team_id: 'gray', points: 1, note: 'Bingo 3rd: Chris Acosta' },
  ]);
  expect(await claimBingoPlace('Alex Weirth')).toBe(1);
});

test('Dorian gives the blackout by hand, and the holder loses it in one step', async ({ page }) => {
  await giveFullCard('Alex Weirth');
  await claimBingoBlackout('Alex Weirth');

  await signIn(page, 'Dorian Raboy');
  await page.goto('/admin/bingo');
  const players = page.getByRole('list', { name: 'Players' }).locator(':scope > li');
  const chris = players.filter({ has: page.getByText('Chris Acosta', { exact: true }) });
  const alex = players.filter({ has: page.getByText('Alex Weirth', { exact: true }) });
  // The holder's switch is on.
  await alex.getByText('Change place').click();
  await expect(alex.getByRole('switch', { name: /Blackout/ })).toBeChecked();
  await alex.getByText('Change place').click();

  await chris.getByText('Change place').click();
  // Saving with nothing changed does nothing.
  await submitAction(page, 'Save');
  await expect(chris.getByRole('status')).toHaveText('Nothing changed.');
  expect(await blackoutAwards()).toHaveLength(1);

  await chris.getByText('Change place').click();
  await chris.getByRole('switch', { name: /Blackout/ }).check();
  await expect(chris).toContainText('Gives the blackout and +3. Alex Weirth loses it and its +3, and keeps their card.');
  await submitAction(page, 'Save');
  await expect(chris.getByRole('status').filter({ hasText: 'Chris' })).toHaveText(
    'Chris Acosta has the blackout. Alex Weirth lost it. Everyone sees it now.',
  );
  await expect(chris.getByText('Blackout', { exact: true })).toBeVisible();
  expect(await blackoutAwards()).toEqual([{ team_id: 'gray', points: 3, note: 'Bingo blackout: Chris Acosta' }]);
  // Alex keeps the full card, but the blackout is given, so it does not wait.
  await expect(alex).toContainText('24 of 24 marked');
  await expect(page.getByText('Check blackout')).toHaveCount(0);
});

test('clear all bingo deletes every card, blackout and bingo point', async ({ page }) => {
  await giveFullLine('Alex Weirth');
  await claimBingoPlace('Alex Weirth');
  await giveFullCard('Chris Acosta');
  await claimBingoBlackout('Chris Acosta');

  await signIn(page, 'Dorian Raboy');
  await page.goto('/admin/bingo');
  await page.getByText('Clear all bingo').click();
  await submitAction(page, 'Yes, clear every card');
  // The answer shows right under the button, which sits below the player list.
  await expect(page.getByRole('status').filter({ hasText: 'Cleared' })).toHaveText('Cleared 2 cards and 2 bingo awards. Bingo is hidden.');
  await expect(page.getByRole('status').filter({ hasText: 'Cleared' })).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Yes, clear every card' })).toBeHidden();
  await expect(page.getByRole('list', { name: 'Players' }).getByText('No card yet')).toHaveCount(6);
  expect(await bingoCardCount()).toBe(0);
  expect(await bingoAwards()).toEqual([]);
  expect(await blackoutAwards()).toEqual([]);
  // Clearing after a test closes bingo again, so no guest starts early.
  await expect(page.getByText('Bingo is hidden. Guests see "Bingo opens at Friday dinner."')).toBeVisible();

  // A second clear says there was nothing left.
  await page.getByText('Clear all bingo').click();
  await submitAction(page, 'Yes, clear every card');
  await expect(page.getByRole('status').filter({ hasText: 'Nothing' })).toHaveText('Nothing to clear. No one has a card yet. Bingo is hidden.');
});

test('Dorian checks a blackout and confirms it, and removing 1st keeps it', async ({ page }, testInfo) => {
  // Alex won 1st with a line and kept going. Ben and Chris also filled their cards.
  await giveFullCard('Alex Weirth');
  await claimBingoPlace('Alex Weirth');
  await giveFullCard('Benjamin Burton');
  await giveFullCard('Chris Acosta');

  await signIn(page, 'Dorian Raboy');
  await page.goto('/admin/bingo');
  await expect(page.getByRole('status', { name: 'Blackouts to check' })).toHaveText('3 blackouts to check.');
  const players = page.getByRole('list', { name: 'Players' }).locator(':scope > li');
  const alex = players.filter({ has: page.getByText('Alex Weirth', { exact: true }) });
  await expect(alex).toContainText('1st');
  await expect(alex).toContainText('Check blackout');
  // The full card shows, every tile marked, with no line outlined: Dorian checks the whole board.
  const alexCard = page.getByRole('list', { name: "Alex Weirth's card", exact: true });
  await expect(alexCard.locator('[data-marked]')).toHaveCount(25);
  await expect(alexCard.locator('[data-line]')).toHaveCount(0);
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-admin-bingo-blackout.png` });

  // Chris unmarks a tile after the page loaded: the confirm gives nothing.
  await unmarkTile('Chris Acosta', 0);
  await players.filter({ has: page.getByText('Chris Acosta', { exact: true }) }).getByText('Confirm blackout').click();
  await submitAction(page, 'Yes, give Chris Acosta the blackout');
  await expect(players.filter({ has: page.getByText('Chris Acosta', { exact: true }) }).getByRole('status')).toHaveText(
    'Chris Acosta has no blackout anymore. Nothing given.',
  );
  expect(await blackoutAwards()).toEqual([]);

  // Alex's blackout: the line place stays, the blackout is added.
  await alex.getByText('Confirm blackout').click();
  await submitAction(page, 'Yes, give Alex Weirth the blackout');
  await expect(alex.getByRole('status')).toHaveText('Alex Weirth has the blackout. Everyone sees it now.');
  await expect(page.getByRole('status', { name: 'Blackouts to check' })).toHaveText('The blackout is given.');
  await expect(alex.getByText('Blackout', { exact: true })).toBeVisible();
  await expect(alex.getByText('1st', { exact: true })).toBeVisible();
  // Ben's full card no longer waits: there is one blackout only.
  await expect(players.filter({ has: page.getByText('Benjamin Burton', { exact: true }) })).not.toContainText('Check blackout');
  expect(await blackoutAwards()).toEqual([{ team_id: 'red', points: 3, note: 'Bingo blackout: Alex Weirth' }]);

  // Removing Alex's 1st (also +3) takes back only the line award.
  await alex.getByText('Change place').click();
  await alex.locator('label', { hasText: 'None' }).click();
  await submitAction(page, 'Save');
  await expect(alex.getByRole('status').filter({ hasText: "Removed Alex Weirth's 1st. Points taken back, card cleared." })).toBeVisible();
  expect(await bingoAwards()).toEqual([]);
  expect(await blackoutAwards()).toHaveLength(1);

  // Removing the blackout frees it for the next full card.
  await alex.getByText('Change place').click();
  await expect(alex.getByLabel('None')).toBeChecked();
  await alex.getByRole('switch', { name: /Blackout/ }).uncheck();
  await submitAction(page, 'Save');
  await expect(alex.getByRole('status').filter({ hasText: "Removed Alex Weirth's blackout. Points taken back, card cleared." })).toBeVisible();
  expect(await blackoutAwards()).toEqual([]);
  await page.reload();
  await expect(page.getByRole('status', { name: 'Blackouts to check' })).toHaveText('1 blackout to check.');
  await expect(players.filter({ has: page.getByText('Benjamin Burton', { exact: true }) })).toContainText('Check blackout');
});

test('not a blackout clears the card but keeps the line place', async ({ page }) => {
  await giveFullCard('Alex Weirth');
  await claimBingoPlace('Alex Weirth');

  await signIn(page, 'Dorian Raboy');
  await page.goto('/admin/bingo');
  const alex = page.getByRole('list', { name: 'Players' }).locator(':scope > li').filter({ has: page.getByText('Alex Weirth', { exact: true }) });
  await alex.getByText('Not a blackout', { exact: true }).click();
  await submitAction(page, "Yes, clear Alex Weirth's card");
  await expect(alex.getByRole('status')).toHaveText("Cleared Alex Weirth's card. Not a blackout.");
  await expect(alex).toContainText('0 of 24 marked');
  await expect(alex.getByText('1st', { exact: true })).toBeVisible();
  await expect(page.getByRole('status', { name: 'Blackouts to check' })).toHaveCount(0);
  expect(await bingoAwards()).toHaveLength(1);
});
