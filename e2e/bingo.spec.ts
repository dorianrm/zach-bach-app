import { expect, test, type Page } from '@playwright/test';
import { teaser, zachTiles } from '../content/bingo-tiles';
import { assignBingoPlace, bingoAwards, blackoutAwards, claimBingoBlackout, claimBingoPlace, giveEmptyCard, giveFullCard, giveFullLine, resetBingo, resetCrawl, resetPins, setBingoMode, setTeamsRevealed, setUploadMode, unmarkTile } from './db';
import { enter, join, secondPhone, signIn, submitAction } from './helpers';

test.beforeEach(async ({ page }) => {
  await Promise.all([resetPins(), resetCrawl(), resetBingo()]);
  await enter(page);
});

const card = (page: Page) => page.getByRole('list', { name: 'Your bingo card' });
const podium = (page: Page) => page.getByRole('list', { name: 'Bingo winners' }).getByRole('listitem');
const close = (page: Page) => page.getByRole('list', { name: 'Who is close' }).getByRole('listitem');
const NO_WINNERS = ['1st: Open', '2nd: Open', '3rd: Open'];
const tiles = (page: Page) => card(page).getByRole('button');
// The card streams in after the page loads, so wait for all 24 tiles before reading them.
async function tileTexts(page: Page) {
  await expect(tiles(page)).toHaveCount(24);
  return tiles(page).allTextContents();
}

// Other files visit /bingo without a reset, so a test that hides or locks bingo opens it again.
test.afterEach(() => setBingoMode('open'));

test('a line still asks for Dorian while a lower place is free, even with 3rd given', async ({ page }) => {
  // 3rd given by hand early, 1st and 2nd free: Alex's line can still win.
  await giveEmptyCard('Benjamin Burton');
  await assignBingoPlace('Benjamin Burton', 3);
  await giveFullLine('Alex Weirth');
  await signIn(page, 'Alex Weirth');
  await page.goto('/bingo');
  await expect(page.getByText('Bingo! Find Dorian to check your card.')).toBeVisible();
  await expect(page.getByText('Bingo! The three places were already taken.')).toHaveCount(0);
});

test('before Dorian opens bingo, the tab shows no card, winners or players, and the API sends none', { tag: '@one-device' }, async ({ page }) => {
  await giveFullLine('Benjamin Burton');
  await claimBingoPlace('Benjamin Burton');
  await setBingoMode('hidden');
  await signIn(page, 'Alex Weirth');
  await page.goto('/bingo');
  await expect(page.getByText('Bingo opens at Friday dinner.')).toBeVisible();
  // A one-line hint of what bingo is, in the same card.
  await expect(page.getByRole('status').filter({ hasText: 'Bingo opens at Friday dinner.' })).toContainText(teaser);
  await expect(card(page)).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Bingo winners' })).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Who is close' })).toHaveCount(0);
  expect(await (await page.request.get('/api/bingo')).json()).toEqual({ mode: 'hidden', winners: [], progress: [], blackout: null });
});

test('the tab bar marks Crawl and Bingo "Soon" until Dorian opens them', async ({ page }, testInfo) => {
  // Photos is open here, so only Crawl and Bingo show Soon.
  await Promise.all([setBingoMode('hidden'), setUploadMode('open')]);
  const tab = (name: string) => page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name });
  const badge = (name: string) => tab(name).getByTestId('soon-badge');
  await page.goto('/');
  await expect(tab('Crawl, opens soon')).toBeVisible();
  await expect(tab('Bingo, opens soon')).toBeVisible();
  await expect(badge('Photos')).toHaveCount(0);
  await expect(badge('Plan')).toHaveCount(0);
  // The pill stays inside its own tab, so it never covers the next label.
  const box = (await badge('Bingo').boundingBox())!;
  const cell = (await tab('Bingo').boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(cell.x + cell.width);
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-tab-soon.png` });

  await Promise.all([setTeamsRevealed(true), setBingoMode('open')]);
  await page.reload();
  await expect(page.getByTestId('soon-badge')).toHaveCount(0);
  await expect(tab('Crawl')).toHaveAccessibleName('Crawl');
});

test('a locked card keeps its marks and the winners, but no tap changes it', async ({ page }, testInfo) => {
  await giveFullLine('Benjamin Burton');
  await claimBingoPlace('Benjamin Burton');
  await signIn(page, 'Alex Weirth');
  await page.goto('/bingo');
  await tapTile(page, 0);
  await setBingoMode('locked');
  // The open page locks on its next poll, without a reload.
  await expect(page.getByText('Bingo is over. Cards are locked.')).toBeVisible();
  await expect(tiles(page).nth(0)).toBeDisabled();
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-bingo-locked.png`, animations: 'disabled' });
  await expect(card(page).getByRole('button', { pressed: true })).toHaveCount(1);
  await expect(podium(page).first()).toContainText('Benjamin Burton');
  await expect(page.getByRole('list', { name: 'Who is close' })).toBeVisible();
  await page.reload();
  await expect(tiles(page).nth(5)).toBeDisabled();
  await expect(card(page).getByRole('button', { pressed: true })).toHaveCount(1);
});

test('a card left open after Dorian hides bingo cannot mark, and goes back to "opens soon"', async ({ page }) => {
  await signIn(page, 'Alex Weirth');
  await page.goto('/bingo');
  await expect(tiles(page)).toHaveCount(24);
  await setBingoMode('hidden');
  await tapTile(page, 0);
  await expect(page.getByText('Bingo opens at Friday dinner.')).toBeVisible();
  await setBingoMode('open');
  await page.reload();
  await expect(card(page).getByRole('button', { pressed: true })).toHaveCount(0);
});

// Waits for the server action's answer, so a reload cannot abort it mid-flight.
async function tapTile(page: Page, index: number) {
  const done = page.waitForResponse((r) => r.request().method() === 'POST');
  await tiles(page).nth(index).click();
  await done;
}

test('a card has 24 tiles and a marked free center', async ({ page }) => {
  await signIn(page, 'Alex Weirth');
  await page.getByRole('link', { name: 'Bingo' }).click();
  await expect(tiles(page)).toHaveCount(24);
  await expect(card(page).getByText('Free', { exact: true })).toBeVisible();
  await expect(card(page).getByRole('button', { pressed: true })).toHaveCount(0);
});

test('two guests get different layouts, and a reload keeps the same one', async ({ page, browser }, testInfo) => {
  await signIn(page, 'Alex Weirth');
  await page.goto('/bingo');
  const alex = await tileTexts(page);

  const other = await secondPhone(browser, testInfo);
  await signIn(other, 'Benjamin Burton');
  await other.goto('/bingo');
  const ben = await tileTexts(other);

  expect(ben).toHaveLength(24);
  expect(ben).not.toEqual(alex);
  expect([...ben].sort()).toEqual([...alex].sort());

  await page.reload();
  expect(await tileTexts(page)).toEqual(alex);
  await other.context().close();
});

test('marks survive a reload and a second browser, and a second tap undoes', async ({ page, browser }, testInfo) => {
  await signIn(page, 'Alex Weirth');
  await page.goto('/bingo');
  await tapTile(page, 0);
  await tapTile(page, 5);
  await tapTile(page, 23);
  await expect(tiles(page).nth(0)).toHaveAttribute('aria-pressed', 'true');

  await page.reload();
  await expect(card(page).getByRole('button', { pressed: true })).toHaveCount(3);
  for (const i of [0, 5, 23]) await expect(tiles(page).nth(i)).toHaveAttribute('aria-pressed', 'true');

  // Same guest on a second phone sees the same marks.
  const other = await secondPhone(browser, testInfo);
  await join(other, 'Alex Weirth', '1234');
  await other.goto('/bingo');
  expect(await tileTexts(other)).toEqual(await tileTexts(page));
  for (const i of [0, 5, 23]) await expect(tiles(other).nth(i)).toHaveAttribute('aria-pressed', 'true');

  // Unmark on the second phone, then the first phone sees it after a reload.
  await tapTile(other, 5);
  await expect(tiles(other).nth(5)).toHaveAttribute('aria-pressed', 'false');
  await page.reload();
  await expect(tiles(page).nth(5)).toHaveAttribute('aria-pressed', 'false');
  await expect(card(page).getByRole('button', { pressed: true })).toHaveCount(2);
  await other.context().close();
});

test('quick taps in a row all save', async ({ page }) => {
  await signIn(page, 'Alex Weirth');
  await page.goto('/bingo');
  let answered = 0;
  page.on('response', (r) => {
    if (r.request().method() === 'POST') answered++;
  });
  // No waiting between taps: the server answers one at a time, after the screen changed.
  for (const i of [1, 2, 3, 4, 6]) await tiles(page).nth(i).click();
  await expect(card(page).getByRole('button', { pressed: true })).toHaveCount(5);
  // Let every answer arrive, then check what the server kept.
  await expect.poll(() => answered).toBe(5);
  await expect(card(page).getByRole('button', { pressed: true })).toHaveCount(5);
  await page.reload();
  await expect(card(page).getByRole('button', { pressed: true })).toHaveCount(5);
});

test('a guest who does not play gets no card', { tag: '@one-device' }, async ({ page }) => {
  await signIn(page, 'Pat Quinn');
  await page.goto('/bingo');
  await expect(page.getByText('Winners show here.')).toBeVisible();
  await expect(card(page)).toHaveCount(0);
});

test("Zach's card has his own text for the Zach tiles, and every tile fits its square", async ({ page }, testInfo) => {
  await signIn(page, 'Zach Luis');
  await page.goto('/bingo');
  const texts = await tileTexts(page);
  expect([...texts].sort()).toEqual([...zachTiles].sort());
  expect(texts).toContain('Hug someone from every team');
  expect(texts).not.toContain('Give Zach a hug');
  // No tile text spills out of its square, the longest Zach tile included.
  const spills = await tiles(page).evaluateAll((els) =>
    els.filter((el) => el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth).map((el) => el.textContent),
  );
  expect(spills).toEqual([]);
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-bingo-zach.png` });
});

test('the tab bar never hides the last row of tiles', async ({ page }, testInfo) => {
  await signIn(page, 'Alex Weirth');
  await page.goto('/bingo');
  await tapTile(page, 0);
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-bingo.png` });

  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const last = await tiles(page).nth(23).boundingBox();
  const tabBar = await page.getByRole('navigation', { name: 'Main' }).boundingBox();
  expect(last!.y + last!.height).toBeLessThanOrEqual(tabBar!.y);
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-bingo-bottom.png` });
});

// The middle row: positions 10, 11, 13, 14 around the free center. Buttons skip the
// center, so they are buttons 10 to 13.
async function finishMiddleRow(page: Page) {
  for (const i of [10, 11, 12, 13]) await tapTile(page, i);
}

test('a line alone does not win: it waits for Dorian', async ({ page }) => {
  await signIn(page, 'Alex Weirth');
  await page.goto('/bingo');
  // Three taps is not a line yet.
  for (const i of [10, 11, 12]) await tapTile(page, i);
  await expect(page.getByText(/^Bingo!/)).toHaveCount(0);
  await tapTile(page, 13);
  await expect(page.getByText('Bingo! Find Dorian to check your card.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Bingo! Find Dorian to check your card.')).toBeVisible();
  await expect(podium(page)).toHaveText(NO_WINNERS);
  expect(await bingoAwards()).toEqual([]);
});

test('one tap from a line: the title says 1 away and the finishing square is dashed', async ({ page }, testInfo) => {
  await signIn(page, 'Alex Weirth');
  await page.goto('/bingo');
  const badge = page.getByText('1 away!');
  await tapTile(page, 10);
  await tapTile(page, 11);
  await expect(badge).toHaveCount(0);
  await expect(card(page).locator('[data-near]')).toHaveCount(0);
  // With the free center, the middle row is 4 of 5. Button 13 (position 14) finishes it.
  await tapTile(page, 12);
  await expect(badge).toBeVisible();
  await expect(card(page).locator('[data-near]')).toHaveCount(1);
  await expect(tiles(page).nth(13)).toHaveAttribute('data-near', 'true');
  // Each marked tile and the free center carry a stamp.
  await expect(card(page).locator('[data-stamp]')).toHaveCount(4);
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-bingo-near.png` });

  await tapTile(page, 13);
  await expect(page.getByText('Bingo! Find Dorian to check your card.')).toBeVisible();
  await expect(badge).toHaveCount(0);
  await expect(card(page).locator('[data-near]')).toHaveCount(0);
});

test('who is close: you first, then every player with a card, live on other phones', async ({ page, browser }, testInfo) => {
  await signIn(page, 'Alex Weirth');
  await page.goto('/bingo');
  await expect(close(page)).toHaveCount(1);
  await expect(close(page).first()).toHaveText(/You: 1\/5$/);

  const ben = await secondPhone(browser, testInfo);
  await signIn(ben, 'Benjamin Burton');
  await ben.goto('/bingo');
  await expect(close(ben)).toHaveCount(2);
  await expect(close(ben).first()).toHaveText(/You: 1\/5$/);
  await expect(close(ben).nth(1)).toHaveText(/Alex Weirth: 1\/5$/);

  // Alex's own row moves at once. Ben's phone sees it within one poll, without a reload.
  for (const i of [10, 11, 12]) await tapTile(page, i);
  await expect(close(page).first()).toHaveText(/You: 4\/5$/);
  await expect(close(page).nth(1)).toHaveText(/Benjamin Burton: 1\/5$/);
  await expect(close(ben).nth(1)).toHaveText(/Alex Weirth: 4\/5$/, { timeout: 8_000 });

  // A guest who does not play sees every player, with no "You" row.
  const pat = await secondPhone(browser, testInfo);
  await signIn(pat, 'Pat Quinn');
  await pat.goto('/bingo');
  await expect(close(pat)).toHaveText([/Alex Weirth: 4\/5$/, /Benjamin Burton: 1\/5$/]);
  await expect(podium(pat)).toHaveText(NO_WINNERS);
  for (const phone of [ben, pat]) await phone.context().close();
});

test('three wins Dorian confirms show on every phone, in confirm order, with a head start', async ({ page, browser }, testInfo) => {
  test.setTimeout(90_000);
  // Pat does not play, and watches. No card, only the banner.
  const pat = page;
  await signIn(pat, 'Pat Quinn');
  await pat.goto('/bingo');
  await expect(podium(pat)).toHaveText(NO_WINNERS);

  const players: Page[] = [];
  for (const name of ['Alex Weirth', 'Benjamin Burton', 'Chris Acosta']) {
    const phone = await secondPhone(browser, testInfo);
    await signIn(phone, name);
    await phone.goto('/bingo');
    await finishMiddleRow(phone);
    await expect(phone.getByText('Bingo! Find Dorian to check your card.')).toBeVisible();
    players.push(phone);
  }
  const [alex, ben, chris] = players;

  // Dorian checks Ben first, so Ben gets 1st even though Alex finished first.
  const dorian = await secondPhone(browser, testInfo);
  await signIn(dorian, 'Dorian Raboy');
  await dorian.goto('/admin/bingo');
  for (const [name, place] of [['Benjamin Burton', '1st'], ['Alex Weirth', '2nd'], ['Chris Acosta', '3rd']]) {
    const row = dorian.getByRole('list', { name: 'Players' }).locator(':scope > li').filter({ has: dorian.getByText(name, { exact: true }) });
    await row.getByText('Confirm bingo').click();
    await submitAction(dorian, `Yes, give ${name} ${place}`);
    await expect(dorian.getByRole('status').filter({ hasText: name })).toHaveText(`${name} is ${place}. Everyone sees it now.`);
  }
  await expect(dorian.getByText('All three places are given.')).toBeVisible();

  // Every phone, none reloaded, shows all three within ~5 s, and each winner sees their place.
  for (const phone of [pat, alex, ben, chris]) {
    await expect(podium(phone)).toHaveText(
      ['1st: Benjamin Burton', '2nd: Alex Weirth', '3rd: Chris Acosta'],
      { timeout: 8_000 },
    );
  }
  await expect(ben.getByText('Bingo! You got 1st.')).toBeVisible();
  await expect(alex.getByText('Bingo! You got 2nd.')).toBeVisible();
  await expect(chris.getByText('Bingo! You got 3rd.')).toBeVisible();
  await alex.screenshot({ path: `test-results/screens/${testInfo.project.name}-bingo-win.png` });
  await alex.getByRole('list', { name: 'Bingo winners' }).scrollIntoViewIfNeeded();
  await alex.screenshot({ path: `test-results/screens/${testInfo.project.name}-bingo-podium.png` });

  // A 4th line has nothing left to wait for.
  await dorian.goto('/bingo');
  await finishMiddleRow(dorian);
  await expect(dorian.getByText('Bingo! The three places were already taken.')).toBeVisible();

  expect(await bingoAwards()).toEqual([
    { team_id: 'gray', points: 3, note: 'Bingo 1st: Benjamin Burton' },
    { team_id: 'red', points: 2, note: 'Bingo 2nd: Alex Weirth' },
    { team_id: 'gray', points: 1, note: 'Bingo 3rd: Chris Acosta' },
  ]);
  // The head start stays hidden until the reveal.
  const state = await alex.request.get('/api/state');
  expect(await state.json()).toMatchObject({ teamsRevealed: false });

  for (const phone of [...players, dorian]) await phone.context().close();
});

test('a confirmed win toasts on open phones, but wins from before the page loaded do not', async ({ page, browser }, testInfo) => {
  // Alex already won 1st before Ben opens the tab. A full card has a line too, and lets Alex
  // win the blackout later.
  await giveFullCard('Alex Weirth');
  expect(await claimBingoPlace('Alex Weirth')).toBe(1);
  const ben = page;
  await signIn(ben, 'Benjamin Burton');
  await ben.goto('/bingo');
  await expect(podium(ben)).toHaveText(['1st: Alex Weirth', '2nd: Open', '3rd: Open']);
  await expect(ben.getByText('got 1st!')).toHaveCount(0);

  // Chris has a line that waits for Dorian. The helper writes the card, so it runs before
  // Chris's phone opens the tab (which would create one).
  await giveFullLine('Chris Acosta');
  const chris = await secondPhone(browser, testInfo);
  await signIn(chris, 'Chris Acosta');
  await chris.goto('/bingo');
  await expect(chris.getByText('Bingo! Find Dorian to check your card.')).toBeVisible();

  // Dorian confirms Chris. Other phones name Chris, and Chris's own phone says "You".
  expect(await claimBingoPlace('Chris Acosta')).toBe(2);
  await expect(ben.getByText('Chris Acosta got 2nd!')).toBeVisible({ timeout: 8_000 });
  await expect(chris.getByText('You got 2nd!')).toBeVisible({ timeout: 8_000 });

  expect(await claimBingoBlackout('Alex Weirth')).toBe(true);
  await expect(ben.getByText('Alex Weirth got the blackout!')).toBeVisible({ timeout: 8_000 });
  await chris.context().close();
});

test('the head start shows on the scoreboard after the reveal', async ({ page }) => {
  await giveFullLine('Alex Weirth');
  await giveFullLine('Benjamin Burton');
  expect(await claimBingoPlace('Alex Weirth')).toBe(1);
  expect(await claimBingoPlace('Benjamin Burton')).toBe(2);

  await signIn(page, 'Dorian Raboy');
  await page.goto('/crawl');
  await expect(page.getByText('Teams are revealed after Friday dinner.')).toBeVisible();
  await page.goto('/admin/crawl');
  await submitAction(page, 'Open');
  await page.goto('/crawl');
  await expect(page.getByRole('listitem', { name: /Red Team: 3 points, your team/ })).toBeVisible();
  await expect(page.getByRole('listitem', { name: /Gray Team: 2 points$/ })).toBeVisible();
});

test('unmarking after a win keeps the place', async ({ page }) => {
  await signIn(page, 'Alex Weirth');
  await page.goto('/bingo');
  await finishMiddleRow(page);
  expect(await claimBingoPlace('Alex Weirth')).toBe(1);
  await page.reload();
  await expect(page.getByText('Bingo! You got 1st.')).toBeVisible();
  await tapTile(page, 10);
  await page.reload();
  await expect(page.getByText('Bingo! You got 1st.')).toBeVisible();
  await expect(podium(page)).toHaveText(['1st: Alex Weirth', '2nd: Open', '3rd: Open']);

  // Finishing the line again does not claim a second place or a second award.
  await tapTile(page, 10);
  expect(await claimBingoPlace('Alex Weirth')).toBe(1);
  expect(await bingoAwards()).toHaveLength(1);
});

test('5 claims at the same moment give exactly 1st, 2nd and 3rd', { tag: '@one-device' }, async () => {
  const names = ['Dorian Raboy', 'Alex Weirth', 'Benjamin Burton', 'Chris Acosta', 'Zach Luis'];
  for (const name of names) await giveFullLine(name);
  const places = await Promise.all(names.map((name) => claimBingoPlace(name)));
  expect(places.filter((p) => p !== null).sort()).toEqual([1, 2, 3]);
  expect(places.filter((p) => p === null)).toHaveLength(2);
  // One row per winner, with that winner's points for their team. Zach plays for his team too.
  const teams: Record<string, string | null> = { 'Dorian Raboy': 'red', 'Alex Weirth': 'red', 'Benjamin Burton': 'gray', 'Chris Acosta': 'gray', 'Zach Luis': 'gray' };
  const expected = names.flatMap((name, i) => {
    const place = places[i];
    const team_id = teams[name];
    if (!place || !team_id) return [];
    return [{ team_id, points: 4 - place, note: `Bingo ${['1st', '2nd', '3rd'][place - 1]}: ${name}` }];
  });
  expect(await bingoAwards()).toEqual(expected.sort((a, b) => b.points - a.points));
});

test('a guest with no team gets a place but no award row', { tag: '@one-device' }, async () => {
  await giveFullLine('Pat Quinn');
  expect(await claimBingoPlace('Pat Quinn')).toBe(1);
  expect(await bingoAwards()).toEqual([]);
});

test("Zach's line and blackout points go to his own team", { tag: '@one-device' }, async () => {
  await giveFullCard('Zach Luis');
  expect(await claimBingoPlace('Zach Luis')).toBe(1);
  expect(await claimBingoBlackout('Zach Luis')).toBe(true);
  expect(await bingoAwards()).toEqual([{ team_id: 'gray', points: 3, note: 'Bingo 1st: Zach Luis' }]);
  expect(await blackoutAwards()).toEqual([{ team_id: 'gray', points: 3, note: 'Bingo blackout: Zach Luis' }]);
});

test('4 blackout claims at the same moment give exactly one blackout', async () => {
  const names = ['Dorian Raboy', 'Alex Weirth', 'Benjamin Burton', 'Chris Acosta'];
  for (const name of names) await giveFullCard(name);
  const won = await Promise.all(names.map((name) => claimBingoBlackout(name)));
  expect(won.filter(Boolean)).toHaveLength(1);
  const winner = names[won.indexOf(true)];
  const team_id = winner === 'Dorian Raboy' || winner === 'Alex Weirth' ? 'red' : 'gray';
  expect(await blackoutAwards()).toEqual([{ team_id, points: 3, note: `Bingo blackout: ${winner}` }]);
  // The holder claiming again keeps it, with no second award.
  expect(await claimBingoBlackout(winner)).toBe(true);
  expect(await blackoutAwards()).toHaveLength(1);
});

test('a line winner can also win the blackout, and a guest with no team gets no blackout award', async () => {
  await giveFullCard('Alex Weirth');
  expect(await claimBingoPlace('Alex Weirth')).toBe(1);
  expect(await claimBingoBlackout('Alex Weirth')).toBe(true);
  expect(await bingoAwards()).toEqual([{ team_id: 'red', points: 3, note: 'Bingo 1st: Alex Weirth' }]);
  expect(await blackoutAwards()).toEqual([{ team_id: 'red', points: 3, note: 'Bingo blackout: Alex Weirth' }]);

  await resetBingo();
  await giveFullCard('Pat Quinn');
  expect(await claimBingoBlackout('Pat Quinn')).toBe(true);
  expect(await blackoutAwards()).toEqual([]);
});

test('the last tap of a full card asks for Dorian, and the confirmed blackout shows on every phone', async ({ page, browser }, testInfo) => {
  // Pat does not play, and watches the banner.
  const pat = page;
  await signIn(pat, 'Pat Quinn');
  await pat.goto('/bingo');

  // Alex fills the card by tapping: 23 tiles written straight to the database, the 24th tapped.
  const alex = await secondPhone(browser, testInfo);
  await signIn(alex, 'Alex Weirth');
  await giveFullCard('Alex Weirth');
  await unmarkTile('Alex Weirth', 0);
  await alex.goto('/bingo');
  await expect(alex.getByText('Blackout! Find Dorian to check your card.')).toHaveCount(0);
  await tapTile(alex, 0);
  await expect(alex.getByText('Blackout! Find Dorian to check your card.')).toBeVisible();
  // Unmarking a tile takes the message away again.
  await tapTile(alex, 0);
  await expect(alex.getByText('Blackout! Find Dorian to check your card.')).toHaveCount(0);
  await tapTile(alex, 0);

  // Chris also has a full card.
  const chris = await secondPhone(browser, testInfo);
  await signIn(chris, 'Chris Acosta');
  await giveFullCard('Chris Acosta');
  await chris.goto('/bingo');
  await expect(chris.getByText('Blackout! Find Dorian to check your card.')).toBeVisible();

  // Dorian confirms Alex's. No phone reloads.
  expect(await claimBingoBlackout('Alex Weirth')).toBe(true);
  for (const phone of [pat, alex, chris]) {
    await expect(podium(phone)).toHaveText([...NO_WINNERS, 'Blackout: Alex Weirth'], { timeout: 8_000 });
  }
  await expect(alex.getByText('Blackout! You got the blackout.')).toBeVisible();
  await expect(chris.getByText('Blackout! Someone already got the blackout.')).toBeVisible();
  await alex.screenshot({ path: `test-results/screens/${testInfo.project.name}-bingo-blackout.png` });
  await alex.context().close();
  await chris.context().close();
});
