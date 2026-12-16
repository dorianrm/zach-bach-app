import { expect, test, type Page } from '@playwright/test';
import {
  insertAward,
  resetBingo,
  resetCrawl,
  resetPhotos,
  resetPins,
  setBingoMode,
  setCrawlFinal,
  setItineraryEdits,
  setPlanView,
  setTeamsRevealed,
  setUploadMode,
} from './db';
import { enter, secondPhone, signIn, submitAction } from './helpers';

// The live view needs Dorian's Live switch, and the times shown follow the phone's clock, so tests set both.
const at = (page: import('@playwright/test').Page, pacific: string) => page.clock.setFixedTime(new Date(`${pacific}-08:00`));

// Leave the switch on Itinerary for the suites that run after this one.
test.afterAll(async () => {
  await Promise.all([setPlanView('before'), setItineraryEdits(null), setUploadMode('open')]);
});

test.beforeEach(async ({ page }) => {
  await Promise.all([
    resetCrawl(),
    resetPins(),
    resetBingo(),
    resetPhotos(),
    setPlanView('before'),
    setItineraryEdits(null),
    setUploadMode('open'),
  ]);
  await enter(page);
});

test('before the weekend, the yellow border marks the next event only', async ({ page }) => {
  await at(page, '2026-12-18T15:00:00');
  await page.goto('/');
  const next = page.getByRole('article').filter({ has: page.getByText('Next', { exact: true }) });
  await expect(next).toHaveCount(1);
  await expect(next.getByRole('heading', { name: 'Dinner at Fogo de Chao' })).toBeVisible();
  // The full header, with Zach's face beside the title.
  await page.screenshot({ path: `test-results/screens/${test.info().project.name}-plan-header.png`, animations: 'disabled' });
  // Later events get no border.
  await expect(page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Airsoft', exact: true }) })).not.toHaveClass(/border-highlight/);
});

test('the itinerary keeps every detail: addresses and notes', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Saturday, Dec 19' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Steeplejack Brewing, Hillsboro' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Oregon Airsoft Arena, Hillsboro' })).toBeVisible();
  await expect(page.getByText('All gear is provided.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add to calendar' })).toBeVisible();
  await expect(page.getByText('Pay Dorian')).toHaveCount(0);
});


test('the calendar sheet: ticks and one file on Apple, one button per event on Google', async ({ page, context }) => {
  // Keep the tests off Google: the new tab opens and closes at once.
  await context.route('https://calendar.google.com/**', (route) => route.abort());
  await page.goto('/');
  const sheet = page.getByRole('dialog', { name: 'Add to calendar' });
  // The Suspense fallback has its own picker, so tap again until the live one opens.
  const openSheet = () =>
    expect(async () => {
      await page.getByRole('button', { name: 'Add to calendar' }).click();
      await expect(sheet).toBeVisible({ timeout: 1000 });
    }).toPass();
  await openSheet();
  const google = sheet.getByRole('link').filter({ hasNotText: 'Apple Calendar' });
  const apple = sheet.getByRole('link', { name: /^Apple Calendar/ });

  // Apple first: every event ticked, one file, no Google buttons.
  await expect(sheet.getByRole('button', { name: 'Apple' })).toHaveAttribute('aria-pressed', 'true');
  await expect(sheet.getByRole('checkbox')).toHaveCount(5);
  await expect(apple).toHaveText('Apple Calendar (5)');
  await expect(google).toHaveCount(0);
  await page.screenshot({ path: `test-results/screens/${test.info().project.name}-calendar-sheet-apple.png` });
  await sheet.getByLabel('Bar crawl').uncheck();
  await expect(apple).toHaveText('Apple Calendar (4)');
  await sheet.getByLabel('Topgolf').uncheck();
  await sheet.getByLabel('Pre-game at Steeplejack').uncheck();
  await sheet.getByLabel('Dinner at Fogo de Chao').uncheck();
  await sheet.getByLabel(/Airsoft$/).uncheck();
  await expect(sheet.getByText('Pick at least one event.')).toBeVisible();
  await expect(apple).toHaveCount(0);

  // Google: no ticks, every event is its own button with its time, whatever Apple had ticked.
  await sheet.getByRole('button', { name: 'Google' }).click();
  await expect(sheet.getByRole('checkbox')).toHaveCount(0);
  await expect(sheet.getByText('Pick at least one event.')).toHaveCount(0);
  await expect(google).toHaveText([
    'Fri 7:00 PMDinner at Fogo de Chao ↗',
    'Fri 9:15 PMBar crawl ↗',
    'Sat 12:30 PMTopgolf ↗',
    'Sat 6:00 PMPre-game at Steeplejack ↗',
    'Sat 8:15 PMAirsoft ↗',
  ]);
  await expect(google.last()).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: `test-results/screens/${test.info().project.name}-calendar-sheet-google.png` });
  // The sheet scrolls to its last line on a short phone.
  const note = sheet.getByText('Google adds one event per tap. Tap each one and save it there.');
  await note.scrollIntoViewIfNeeded();
  await expect(note).toBeInViewport({ ratio: 1 });

  const dinner = google.first();
  await expect(dinner).toHaveAttribute('target', '_blank');
  await expect(dinner).toHaveAttribute('href', /^https:\/\/calendar\.google\.com\/calendar\/render\?.*Fogo/);
  const popup = page.waitForEvent('popup');
  await dinner.click();
  await (await popup).close();
  await expect(google).toHaveText(['OpenedDinner at Fogo de Chao', 'Fri 9:15 PMBar crawl ↗', 'Sat 12:30 PMTopgolf ↗', 'Sat 6:00 PMPre-game at Steeplejack ↗', 'Sat 8:15 PMAirsoft ↗']);

  // Reopening the sheet keeps Google picked, and clears "Opened".
  await sheet.getByRole('button', { name: 'Close' }).click();
  await openSheet();
  await expect(sheet.getByRole('button', { name: 'Google' })).toHaveAttribute('aria-pressed', 'true');
  await expect(google.first()).toHaveText('Fri 7:00 PMDinner at Fogo de Chao ↗');

  // The narrowest phone we support.
  await page.setViewportSize({ width: 375, height: 667 });
  await expect(google.last()).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: `test-results/screens/${test.info().project.name}-calendar-sheet-375.png` });
});

test('during the crawl, Plan shows it big with the scoreboard, what is next, and your tiles', async ({ page }) => {
  await setPlanView('live');
  await setTeamsRevealed(true);
  await insertAward({ team_id: 'red', points: 3, source: 'bonus' });
  await signIn(page, 'Alex Weirth');
  await page.goto('/bingo'); // Creates the bingo card the tile reads.
  await at(page, '2026-12-18T22:00:00');
  await page.goto('/');

  const now = page.getByRole('region', { name: 'Happening now' });
  await expect(now.getByRole('heading', { name: 'Bar crawl' })).toBeVisible();
  await expect(now.getByRole('link', { name: 'Open the crawl' })).toHaveAttribute('href', '/crawl');
  await expect(page.getByRole('region', { name: 'Up next' })).toContainText('Topgolf');
  await expect(page.getByRole('region', { name: 'Up next' })).toContainText('in 14h 30m');
  await expect(page.getByRole('link', { name: 'Red Team: 1st with 3 points' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Bingo: best line 1 of 5' })).toBeVisible();
  await expect(page.getByText('No photos yet. Add the first one.')).toBeVisible();
  await expect(page.getByRole('region', { name: 'The weekend' })).toContainText('Dinner at Fogo de Chao (done)');
  // The countdown is gone, and the header is compact.
  await expect(page.getByRole('timer')).toHaveCount(0);
  await page.screenshot({ path: `test-results/screens/${test.info().project.name}-plan-live-crawl.png` });

  await page.getByText('See the full plan').click();
  await expect(page.getByRole('heading', { name: 'Friday, Dec 18' })).toBeVisible();
});

test('the live tiles follow the switches: a lone tile takes the row, Hidden and Locked change the text', async ({ page }, testInfo) => {
  // Teams not revealed, Photos Hidden: Bingo is alone in its row, and Photos says it opens soon.
  await setPlanView('live');
  await setUploadMode('hidden');
  await signIn(page, 'Alex Weirth');
  await page.goto('/bingo'); // Creates the bingo card the tile reads.
  await at(page, '2026-12-18T22:00:00');
  await page.goto('/');
  const bingo = page.getByRole('link', { name: 'Bingo: best line 1 of 5' });
  await expect(bingo).toContainText('4 to go');
  const row = (await page.getByRole('region', { name: 'Up next' }).boundingBox())!;
  expect((await bingo.boundingBox())!.width).toBeCloseTo(row.width, 0);
  await expect(page.getByText('Photos open soon.')).toBeVisible();
  await page.getByText('Photos open soon.').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-plan-live-lone-tile.png` });

  // Crawl and Bingo Locked: the team tile says Final, and Bingo is over. Two tiles share the row.
  await insertAward({ team_id: 'red', points: 3, source: 'bonus' });
  await Promise.all([setTeamsRevealed(true), setCrawlFinal(true), setBingoMode('locked'), setUploadMode('open')]);
  await page.reload();
  const team = page.getByRole('link', { name: 'Red Team: finished 1st with 3 points' });
  await expect(team).toContainText('Your team · Final');
  await expect(bingo).toContainText('Bingo is over');
  expect((await bingo.boundingBox())!.width).toBeLessThan(row.width / 2);
  await expect(page.getByText('No photos yet. Add the first one.')).toBeVisible();
});

test('at dinner, the big button opens bingo only once Dorian opens it', { tag: '@one-device' }, async ({ page }) => {
  await setPlanView('live');
  await setBingoMode('hidden');
  await at(page, '2026-12-18T19:30:00');
  await page.goto('/');
  const now = page.getByRole('region', { name: 'Happening now' });
  await expect(now.getByRole('link', { name: 'Directions to 930 SW 6th Ave, Portland, OR' })).toHaveText('Directions');
  await expect(now.getByRole('link', { name: 'Open bingo' })).toHaveCount(0);

  await setBingoMode('open');
  await page.reload();
  await expect(now.getByRole('link', { name: 'Open bingo' })).toHaveAttribute('href', '/bingo');
});

test('between events, Plan shows what is next', async ({ page }) => {
  await setPlanView('live');
  await signIn(page, 'Alex Weirth');
  await at(page, '2026-12-19T10:00:00');
  await page.goto('/');
  const next = page.getByRole('region', { name: 'Next up' });
  await expect(next.getByRole('heading', { name: 'Topgolf' })).toBeVisible();
  await expect(next.getByRole('link', { name: 'Directions to Topgolf Hillsboro' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Up next' })).toContainText('Pre-game at Steeplejack');
});

test('a visitor who has not signed in gets a sign-in tile during the weekend', async ({ page }) => {
  await setPlanView('live');
  await at(page, '2026-12-18T19:30:00');
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Happening now' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Sign in to see your team/ })).toHaveAttribute('href', '/join?next=%2F');
});

test('on Itinerary, Plan shows the full itinerary after the weekend too', async ({ page }) => {
  await at(page, '2026-12-19T23:00:00');
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Saturday, Dec 19' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Happening now' })).toHaveCount(0);
  await expect(page.getByRole('timer')).toHaveCount(0);
});

test('Dorian taps Live and Itinerary on Plan admin, and guests follow', async ({ page, browser }, testInfo) => {
  const guest = await secondPhone(browser, testInfo);
  await signIn(guest, 'Alex Weirth');

  await signIn(page, 'Dorian Raboy');
  await page.goto('/more');
  await page.getByRole('link', { name: 'Plan admin' }).click();
  // Itinerary is the default: no Auto, nothing follows the clock.
  await expect(page.getByRole('button', { name: 'Itinerary', pressed: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Auto' })).toHaveCount(0);

  // Before the weekend (the suite runs before Dec 18), Live shows what is next.
  await submitAction(page, 'Live');
  await expect(page.getByRole('button', { name: 'Live', pressed: true })).toBeVisible();
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-plan-admin.png`, animations: 'disabled' });
  await guest.goto('/');
  await expect(guest.getByRole('region', { name: 'Next up' }).getByRole('heading', { name: 'Dinner at Fogo de Chao' })).toBeVisible();
  await expect(guest.getByRole('timer')).toHaveCount(0);

  // During the weekend, Itinerary keeps the full plan, and the clock alone never makes it live.
  await submitAction(page, 'Itinerary');
  await at(guest, '2026-12-18T22:00:00');
  await guest.goto('/');
  await expect(guest.getByRole('heading', { name: 'Friday, Dec 18' })).toBeVisible();
  await expect(guest.getByRole('region', { name: 'Happening now' })).toHaveCount(0);

  await submitAction(page, 'Live');
  await guest.reload();
  await expect(guest.getByRole('region', { name: 'Happening now' })).toBeVisible();
  await guest.context().close();
});

test('the Plan tab gets a live dot while Plan shows the live view, on every tab', async ({ page }) => {
  const dot = page.getByRole('navigation', { name: 'Main' }).getByTestId('live-dot');

  await at(page, '2026-12-18T15:00:00');
  await page.goto('/');
  await expect(page.getByText('Next', { exact: true })).toBeVisible();
  await expect(dot).toHaveCount(0);

  // The clock alone never turns it on. Dorian's Live does, on other tabs too.
  await at(page, '2026-12-18T22:00:00');
  await page.goto('/more');
  await expect(dot).toHaveCount(0);
  await setPlanView('live');
  await page.reload();
  await expect(dot).toBeVisible();

  await setPlanView('before');
  await page.reload();
  await expect(page.getByRole('heading', { name: /^(Me|Who are you\?)$/ })).toBeVisible();
  await expect(dot).toHaveCount(0);
});

// Saves an event's form on Plan admin and waits for the server action's answer.
async function saveEvent(page: Page, title: string, fields: { start?: string; end?: string; place?: string }) {
  const row = page.locator('details').filter({ hasText: title });
  if (!(await row.evaluate((d: HTMLDetailsElement) => d.open))) await row.locator('summary').click();
  for (const [name, value] of Object.entries(fields)) await row.getByLabel(name[0].toUpperCase() + name.slice(1), { exact: true }).fill(value);
  const done = page.waitForResponse((r) => r.request().method() === 'POST');
  await row.getByRole('button', { name: 'Save' }).click();
  await done;
  return row;
}

test('Dorian moves an event from Plan admin, guests see it, and Reset puts it back', async ({ page, browser }, testInfo) => {
  const guest = await secondPhone(browser, testInfo);
  await signIn(page, 'Dorian Raboy');
  await page.goto('/admin/plan');

  // An end before the start is refused, and nothing is saved. (The phone's picker already
  // keeps the start on the event's day.)
  let row = await saveEvent(page, 'Airsoft', { start: '2026-12-19T21:00', end: '2026-12-19T20:00' });
  await expect(row.getByText('The end must come after the start.')).toBeVisible();
  await expect(row.getByText('Edited', { exact: true })).toHaveCount(0);
  // What Dorian typed stays, so he fixes one field instead of typing both again.
  await expect(row.getByLabel('Start', { exact: true })).toHaveValue('2026-12-19T21:00');
  await expect(row.getByLabel('End', { exact: true })).toHaveValue('2026-12-19T20:00');

  // A start after the next event would put Plan out of time order.
  const dinner = await saveEvent(page, 'Dinner at Fogo de Chao', { start: '2026-12-18T22:00', end: '2026-12-18T23:00' });
  await expect(dinner.getByText('This would start after Bar crawl (9:15 PM). Move that one first.')).toBeVisible();
  await expect(dinner.getByText('Edited', { exact: true })).toHaveCount(0);

  row = await saveEvent(page, 'Airsoft', { start: '2026-12-19T21:00', end: '2026-12-19T23:30', place: 'Back field' });
  await expect(row.getByText('Saved. Phones get it on their next load.')).toBeVisible();
  await expect(row.getByText('Edited', { exact: true })).toBeVisible();
  await expect(row.getByText('Original: 8:15 PM to 10:30 · Oregon Airsoft Arena, Hillsboro')).toBeVisible();
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-plan-admin-edit.png` });

  await guest.goto('/');
  const card = guest.getByRole('article').filter({ has: guest.getByRole('heading', { name: 'Airsoft', exact: true }) });
  await expect(card).toContainText(/9:00\s*PM to 11:30/);
  await expect(card.getByRole('link', { name: 'Back field' })).toBeVisible();

  const done = page.waitForResponse((r) => r.request().method() === 'POST');
  await row.getByRole('button', { name: 'Reset' }).click();
  await done;
  await expect(row.getByText('Back to the original times and place.')).toBeVisible();
  await expect(row.getByText('Edited', { exact: true })).toHaveCount(0);
  await guest.reload();
  await expect(guest.getByRole('article').filter({ has: guest.getByRole('heading', { name: 'Airsoft', exact: true }) })).toContainText(/8:15\s*PM to 10:30/);
  await guest.context().close();
});

test('a TBD event gets a time and a place, and Reset puts back the original', async ({ page }) => {
  // Every content card has a time now, so an edit clears one to make it TBD.
  await setItineraryEdits({
    updatedAt: '2026-12-01T09:00',
    cards: { Pub: { start: null, end: null, place: null, address: null } },
  });
  await signIn(page, 'Dorian Raboy');
  await page.goto('/');
  const card = page.getByRole('article').filter({ hasText: 'Pre-game at Steeplejack' });
  await expect(card).toContainText('TBD');

  await page.goto('/admin/plan');
  const row = await saveEvent(page, 'Pre-game at Steeplejack', { start: '2026-12-19T18:30', place: 'Test Tavern' });
  await expect(row.getByText('Saved. Phones get it on their next load.')).toBeVisible();
  await page.goto('/');
  await expect(card).toContainText(/6:30\s*PM/);
  await expect(card).toContainText('Test Tavern');

  await page.goto('/admin/plan');
  const again = page.locator('details').filter({ hasText: 'Pre-game at Steeplejack' });
  await again.locator('summary').click();
  const done = page.waitForResponse((r) => r.request().method() === 'POST');
  await again.getByRole('button', { name: 'Reset' }).click();
  await done;
  await expect(again.getByText('Back to the original times and place.')).toBeVisible();
  await page.goto('/');
  await expect(card).toContainText(/6:00\s*PM/);
  await expect(card).toContainText('Steeplejack Brewing, Hillsboro');
});

test('an edited end moves the calendar file', { tag: '@one-device' }, async ({ page }) => {
  await setItineraryEdits({
    updatedAt: '2026-12-01T09:00',
    cards: { Airsoft: { start: '2026-12-19T21:00', end: '2026-12-19T23:30', place: null, address: null } },
  });

  // Same UID as before the edit, so a calendar app can match the event.
  const ics = (await (await page.request.get('/api/calendar.ics')).text()).replace(/\r\n /g, '');
  expect(ics).toContain('UID:2026-12-19T20:15-airsoft@zach-attack');
  expect(ics).toContain('DTSTART:20261220T050000Z');
  expect(ics).toContain('DTEND:20261220T073000Z');
});
