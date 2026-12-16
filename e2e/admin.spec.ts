import { expect, test, type Page } from '@playwright/test';
import { organizerPages } from '../lib/organizer';
import { pinFingerprint } from '../lib/pin';
import { signSession, SESSION_COOKIE } from '../lib/session';
import { clearLaunchTicks, guestId, resetPins, setBingoMode, setFailedAttempts, setPlanView, setTeamsRevealed, setUploadMode } from './db';
import { ADMIN_PIN, ADMIN_PIN_HASH, SESSION_SECRET } from './env';
import { enter, expectSignedInAs, joinAsOrganizer, secondPhone, setPin, signIn, submitAction } from './helpers';

async function signInAsOrganizer(page: Page) {
  await joinAsOrganizer(page, ADMIN_PIN);
  // Unlocked, /admin has nothing to show: it sends the organizer on to Me, which lists the pages.
  await page.goto('/admin');
  await expect(page).toHaveURL('/more');
  await expect(page.getByRole('heading', { name: 'Organizer' })).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await resetPins();
  await enter(page);
});

// The defaults other files expect: bingo open, teams hidden, uploads hidden, Plan on Itinerary.
test.afterEach(() =>
  Promise.all([setBingoMode('open'), setTeamsRevealed(false), setUploadMode('hidden'), setPlanView('before'), clearLaunchTicks()]),
);

test('a guest cannot reach admin or any organizer page', { tag: '@one-device' }, async ({ page }) => {
  await signIn(page, 'Alex Weirth');

  await page.goto('/more');
  await expect(page.getByRole('heading', { name: 'Organizer' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Guest PINs' })).toHaveCount(0);

  await page.goto('/admin');
  await expect(page.getByText('This page is for the organizer only.')).toBeVisible();

  // Every page in lib/organizer.ts, so a new admin page is checked as soon as it is listed.
  for (const { href } of organizerPages) {
    await page.goto(href);
    await expect(page, href).toHaveURL(`/admin?next=${encodeURIComponent(href)}`);
    await expect(page.getByText('This page is for the organizer only.'), href).toBeVisible();
  }
});

test('the organizer signs in with the admin PIN, which also unlocks admin', async ({ page }) => {
  // Nothing on /join marks the organizer: same label, same message as any guest.
  await page.goto('/join');
  await page.getByRole('button', { name: 'Dorian Raboy', exact: true }).click();
  await expect(page.getByLabel('Your PIN')).toBeVisible();
  await expect(page.getByText('Pick a PIN for your profile.')).toHaveCount(0);
  await joinAsOrganizer(page, '000000');
  await expect(page.getByText('Wrong PIN.')).toBeVisible();

  await signInAsOrganizer(page);
  await page.goto('/more');
  await expect(page.getByText('Signed in as Dorian Raboy.')).toBeVisible();
  // Flat Organizer section: each admin page is one tap from More.
  await expect(page.getByRole('heading', { name: 'Organizer' })).toBeVisible();
  await page.screenshot({ path: `test-results/screens/${test.info().project.name}-more-organizer.png` });
  await page.getByRole('link', { name: 'Guest PINs' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Alex Weirth' })).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: 'Dorian Raboy' })).toHaveCount(0);
});

// Each guest tab with an admin page (`tab` in lib/organizer.ts) has a one-tap shortcut to it.
// Plan is the home page, every other tab is at /<tab>.
const tabShortcuts = organizerPages.flatMap(({ tab, href, label }) =>
  tab ? [{ path: tab === 'plan' ? '/' : `/${tab}`, href, label }] : [],
);

// Each tab draws its title in another place while closed and while open, so both get checked.
const tabStates = [
  { state: 'closed', set: () => Promise.all([setBingoMode('hidden'), setTeamsRevealed(false), setUploadMode('hidden')]) },
  { state: 'open', set: () => Promise.all([setBingoMode('open'), setTeamsRevealed(true), setUploadMode('open')]) },
];

test('each tab has a gear to its admin page, for the organizer only', async ({ page }) => {
  for (const { state, set } of tabStates) {
    await set();
    // Off the last admin page first: signIn reloads, and Alex there is sent on to /admin.
    await page.goto('/more');
    await signIn(page, 'Alex Weirth');
    for (const { path, label } of tabShortcuts) {
      await page.goto(path);
      await expect(page.getByRole('navigation', { name: 'Main' }), `${state} ${path}`).toBeVisible();
      await expect(page.getByRole('link', { name: label }), `${state} ${path}`).toHaveCount(0);
    }

    await signIn(page, 'Dorian Raboy');
    for (const { path, href, label } of tabShortcuts) {
      await page.goto(path);
      const link = page.getByRole('link', { name: label });
      await expect(link, `${state} ${path}`).toBeVisible();
      const tab = href.split('/').pop();
      await page.screenshot({ path: `test-results/screens/${test.info().project.name}-admin-gear-${tab}-${state}.png` });
      await link.click();
      await expect(page, `${state} ${path}`).toHaveURL(href);
    }
  }

  // Plan during the weekend: the gear moves onto the big card, or onto "The weekend" when no
  // event is left (Plan admin forced live after the last one).
  const gear = page.getByRole('link', { name: 'Plan admin' });
  await setPlanView('live');
  await page.clock.setFixedTime(new Date('2026-12-18T19:30:00-08:00'));
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Happening now' }).getByRole('link', { name: 'Plan admin' })).toBeVisible();
  await expect(gear).toHaveCount(1);
  await page.screenshot({ path: `test-results/screens/${test.info().project.name}-admin-gear-plan-live.png` });
  await page.clock.setFixedTime(new Date('2026-12-21T12:00:00-08:00'));
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'The weekend' }).getByRole('link', { name: 'Plan admin' })).toBeVisible();
  await expect(gear).toHaveCount(1);
});

test('10 wrong tries at /join lock the organizer, but not the re-prompt on their own phone', async ({
  page,
  browser,
}, testInfo) => {
  // The organizer's phone: signed in, but the 12-hour admin window has passed.
  const expired = await signSession(
    {
      guestId: await guestId('Dorian Raboy'),
      pinVersion: pinFingerprint(ADMIN_PIN_HASH),
      adminUntil: Math.floor(Date.now() / 1000) - 60,
    },
    Buffer.from(SESSION_SECRET, 'base64'),
  );
  await page.context().addCookies([{ name: SESSION_COOKIE, value: expired, url: page.url() }]);
  await expectSignedInAs(page, 'Dorian Raboy');

  // A troll on another phone, 8 wrong tries in. The 9th must not lock, the 10th must.
  await setFailedAttempts('Dorian Raboy', 8);
  const troll = await secondPhone(browser, testInfo);
  await joinAsOrganizer(troll, '000000');
  await expect(troll.getByText('Wrong PIN.')).toBeVisible();
  await joinAsOrganizer(troll, '000000');
  await expect(troll.getByText(/Too many wrong tries/)).toBeVisible();
  await joinAsOrganizer(troll, ADMIN_PIN);
  await expect(troll.getByText(/Too many wrong tries/)).toBeVisible();
  await troll.context().close();

  // The organizer page asks for the PIN, then returns to itself.
  await page.goto('/admin/crawl');
  await expect(page).toHaveURL('/admin?next=%2Fadmin%2Fcrawl');
  await page.getByLabel('Admin PIN').fill(ADMIN_PIN);
  await submitAction(page, 'Unlock admin');
  await expect(page).toHaveURL('/admin/crawl');
  await expect(page.getByRole('heading', { name: 'Crawl admin' })).toBeVisible();
});

test('the organizer views a guest PIN', async ({ page }) => {
  await setPin('Benjamin Burton', '2468');

  await signIn(page, 'Dorian Raboy');
  await page.goto('/admin/pins');
  const blair = page.getByRole('listitem').filter({ hasText: 'Benjamin Burton' });
  await blair.getByText('Show PIN').click();
  await expect(blair.getByText('2468')).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: 'Chris Acosta' }).getByText('No PIN yet')).toBeVisible();
});

test('reset clears the PIN and signs the guest out on their phone', async ({ page, browser }, testInfo) => {
  const phone2 = await secondPhone(browser, testInfo);
  await signIn(phone2, 'Chris Acosta', '1111');
  await expectSignedInAs(phone2, 'Chris Acosta');

  await signIn(page, 'Dorian Raboy');
  await page.goto('/admin/pins');
  const casey = page.getByRole('listitem').filter({ hasText: 'Chris Acosta' });
  // The first tap only asks. Keep backs out and the PIN stays.
  await casey.getByRole('button', { name: 'Reset' }).click();
  await casey.getByRole('button', { name: 'Keep' }).click();
  await expect(casey.getByText('Show PIN')).toBeVisible();

  await casey.getByRole('button', { name: 'Reset' }).click();
  await casey.getByRole('button', { name: 'Yes, sign out Chris Acosta' }).click();
  await expect(casey.getByText('No PIN yet')).toBeVisible();

  await expectSignedInAs(phone2, null);
  await phone2.context().close();
});

test('the launch checklist reads the live state and keeps what Dorian ticks', async ({ page }) => {
  await Promise.all([setTeamsRevealed(true), setBingoMode('hidden')]);
  await signInAsOrganizer(page);
  // A folded card on Me, under the Organizer links, with the count on its summary.
  const card = page.locator('details').filter({ hasText: 'Launch checklist' });
  await expect(card.locator('summary')).toContainText(/\d+ of \d+ done/);
  await card.locator('summary').click();
  await expect(card.getByText('Crawl is Hidden: Needs work')).toBeVisible();
  await expect(card.getByText('Crawl is Hidden: Needs work')).toBeVisible();
  await expect(card.getByText('Bingo is Hidden: Ready')).toBeVisible();

  // The live rows follow the app: hide the crawl and the row turns ready on the next load.
  await setTeamsRevealed(false);
  await page.reload();
  await card.locator('summary').click();
  await expect(card.getByText('Crawl is Hidden: Ready')).toBeVisible();

  // A step Dorian ticks stays ticked after a reload, and a second tap takes it back.
  const step = card.getByRole('button', { name: /Run the seed after the last content edit/ });
  await expect(step).toHaveAttribute('aria-pressed', 'false');
  await step.click();
  await expect(step).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await card.locator('summary').click();
  await expect(step).toHaveAttribute('aria-pressed', 'true');
  await step.click();
  await expect(step).toHaveAttribute('aria-pressed', 'false');
  await page.screenshot({ path: `test-results/screens/${test.info().project.name}-launch-checklist.png` });
});
