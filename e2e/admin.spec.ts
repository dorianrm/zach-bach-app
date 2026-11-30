import { expect, test, type Page } from '@playwright/test';
import { organizerPages } from '../lib/organizer';
import { pinFingerprint } from '../lib/pin';
import { signSession, SESSION_COOKIE } from '../lib/session';
import { guestId, resetPins, setFailedAttempts } from './db';
import { ADMIN_PIN, ADMIN_PIN_HASH, SESSION_SECRET } from './env';
import { enter, expectSignedInAs, joinAsOrganizer, secondPhone, setPin, signIn, submitAction } from './helpers';

async function signInAsOrganizer(page: Page) {
  await joinAsOrganizer(page, ADMIN_PIN);
  await page.goto('/admin');
  await expect(page.getByText('Admin is unlocked on this device for 12 hours.')).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await resetPins();
  await enter(page);
});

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
  await casey.getByRole('button', { name: 'Reset' }).click();
  await expect(casey.getByText('No PIN yet')).toBeVisible();

  await expectSignedInAs(phone2, null);
  await phone2.context().close();
});
