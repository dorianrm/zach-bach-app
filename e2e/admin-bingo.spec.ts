import { expect, test } from '@playwright/test';
import { bingoAwards, bingoCardCount, claimBingoPlace, giveFullLine, resetBingo, resetCrawl, resetPins, unmarkTile } from './db';
import { ADMIN_PIN } from './env';
import { enter, join, joinAsOrganizer, secondPhone, submitAction } from './helpers';

test.beforeEach(async ({ page }) => {
  await resetPins();
  await resetCrawl();
  await resetBingo();
  await enter(page);
});

test('a guest cannot reach bingo admin', async ({ page }) => {
  await join(page, 'Alex Weirth', '1234', { setup: true });
  await page.goto('/admin/bingo');
  await expect(page).toHaveURL('/admin?next=%2Fadmin%2Fbingo');
});

test('Dorian sees every player, and removing a wrong win keeps the other places', async ({ page }, testInfo) => {
  for (const name of ['Alex Weirth', 'Benjamin Burton', 'Chris Acosta']) {
    await giveFullLine(name);
    await claimBingoPlace(name);
  }

  await joinAsOrganizer(page, ADMIN_PIN);
  await page.goto('/more');
  await page.getByRole('link', { name: 'Bingo admin' }).click();
  const players = page.getByRole('list', { name: 'Players' }).getByRole('listitem');
  // Winners first, then the rest. Zach does not play, so he is not listed.
  await expect(players).toHaveCount(4);
  await expect(players.nth(0)).toContainText('Alex Weirth1st');
  await expect(players.nth(1)).toContainText('Benjamin Burton2nd');
  await expect(players.nth(2)).toContainText('Chris Acosta3rd');
  await expect(players.nth(0)).toContainText('5 of 24 marked');
  await expect(players.nth(3)).toContainText('Dorian RaboyNo card yet');
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-admin-bingo.png` });

  await page.getByText("Remove Benjamin Burton's win").click();
  await submitAction(page, 'Yes, remove 2nd');
  // The answer shows where Dorian tapped, and the panel is gone.
  const ben = players.filter({ hasText: 'Benjamin Burton' });
  await expect(ben.getByRole('status')).toHaveText("Removed Benjamin Burton's 2nd. Points taken back, card cleared.");
  await expect(page.getByText("Remove Benjamin Burton's win")).toHaveCount(0);
  await expect(ben).toContainText('0 of 24 marked');
  await expect(ben.getByText('2nd', { exact: true })).toHaveCount(0);
  expect(await bingoAwards()).toEqual([
    { team_id: 'red', points: 3, note: 'Bingo 1st: Alex Weirth' },
    { team_id: 'gray', points: 1, note: 'Bingo 3rd: Chris Acosta' },
  ]);
  // 2nd was not the last place taken, so it stays empty. Ben can still play.
  await giveFullLine('Dorian Raboy');
  expect(await claimBingoPlace('Dorian Raboy')).toBeNull();

  // Removing the last place taken opens the places after the highest one left:
  // only 1st remains, so the next lines get 2nd, then 3rd.
  await page.reload();
  await page.getByText("Remove Chris Acosta's win").click();
  await submitAction(page, 'Yes, remove 3rd');
  expect(await claimBingoPlace('Dorian Raboy')).toBe(2);
});

test('Dorian checks a line on the card, then confirms it or clears it', async ({ page, browser }, testInfo) => {
  await giveFullLine('Alex Weirth');
  await giveFullLine('Chris Acosta');
  await giveFullLine('Benjamin Burton');
  const alex = await secondPhone(browser, testInfo);
  await join(alex, 'Alex Weirth', '1234', { setup: true });
  await alex.goto('/bingo');
  await expect(alex.getByText('Bingo! Find Dorian to check your card.')).toBeVisible();

  await joinAsOrganizer(page, ADMIN_PIN);
  await page.goto('/admin/bingo');
  await expect(page.getByRole('status', { name: 'Lines to check' })).toHaveText('3 lines to check.');
  // Lines to check come first, each with its card.
  const players = page.getByRole('list', { name: 'Players' }).locator(':scope > li');
  for (const i of [0, 1, 2]) await expect(players.nth(i)).toContainText('Check card');
  await expect(players.nth(3)).toContainText('Dorian RaboyNo card yet');
  // The card as the guest sees it: the top row and the free center are marked.
  const alexCard = page.getByRole('list', { name: "Alex Weirth's card" });
  await expect(alexCard.getByRole('listitem')).toHaveCount(25);
  await expect(alexCard.locator('[data-marked]')).toHaveCount(6);
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-admin-bingo-waiting.png` });

  // Confirm: 1st, points, and Alex's phone shows it without a reload.
  await page.getByText("Confirm Alex Weirth's bingo").click();
  await submitAction(page, 'Yes, give Alex Weirth 1st');
  await expect(page.getByRole('status').filter({ hasText: 'Alex' })).toHaveText('Alex Weirth is 1st. Everyone sees it now.');
  await expect(alexCard).toHaveCount(0);
  await expect(players.filter({ hasText: 'Alex Weirth' }).getByText('1st', { exact: true })).toBeVisible();
  await expect(page.getByRole('status', { name: 'Lines to check' })).toHaveText('2 lines to check.');
  await expect(alex.getByText('Bingo! You got 1st.')).toBeVisible({ timeout: 8_000 });
  expect(await bingoAwards()).toEqual([{ team_id: 'red', points: 3, note: 'Bingo 1st: Alex Weirth' }]);

  // Not a bingo: Chris's marks are cleared and Chris leaves the list.
  await page.getByText('Not a bingo for Chris Acosta').click();
  await submitAction(page, "Yes, clear Chris Acosta's card");
  await expect(page.getByRole('status').filter({ hasText: 'Chris' })).toHaveText("Cleared Chris Acosta's card. Not a bingo.");
  await expect(page.getByRole('list', { name: "Chris Acosta's card" })).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Players' }).getByRole('listitem').filter({ hasText: 'Chris Acosta' })).toContainText('0 of 24 marked');

  // Ben unmarks a tile after the page loaded: the confirm gives nothing.
  await unmarkTile('Benjamin Burton', 0);
  await page.getByText("Confirm Benjamin Burton's bingo").click();
  await submitAction(page, 'Yes, give Benjamin Burton 2nd');
  await expect(page.getByRole('status').filter({ hasText: 'Benjamin' })).toHaveText('Benjamin Burton has no line anymore. Nothing given.');
  expect(await bingoAwards()).toHaveLength(1);
  await alex.context().close();
});

test('clear all bingo deletes every card and bingo point', async ({ page }) => {
  await giveFullLine('Alex Weirth');
  await claimBingoPlace('Alex Weirth');
  await giveFullLine('Chris Acosta');

  await joinAsOrganizer(page, ADMIN_PIN);
  await page.goto('/admin/bingo');
  await page.getByText('Clear all bingo').click();
  await submitAction(page, 'Yes, clear every card');
  // The answer shows right under the button, which sits below the player list.
  await expect(page.getByRole('status').filter({ hasText: 'Cleared' })).toHaveText('Cleared 2 cards and 1 bingo award.');
  await expect(page.getByRole('status').filter({ hasText: 'Cleared' })).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Yes, clear every card' })).toBeHidden();
  await expect(page.getByRole('list', { name: 'Players' }).getByText('No card yet')).toHaveCount(4);
  expect(await bingoCardCount()).toBe(0);
  expect(await bingoAwards()).toEqual([]);

  // A second clear says there was nothing left.
  await page.getByText('Clear all bingo').click();
  await submitAction(page, 'Yes, clear every card');
  await expect(page.getByRole('status').filter({ hasText: 'Nothing' })).toHaveText('Nothing to clear. No one has a card yet.');
});
