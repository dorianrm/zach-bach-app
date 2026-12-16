import { expect, type Browser, type Page, type TestInfo } from '@playwright/test';
import { encryptPin, parseKey, pinFingerprint } from '../lib/pin';
import { ADMIN_TTL, SESSION_COOKIE, signSession } from '../lib/session';
import { setGuestPin } from './db';
import { ADMIN_PIN_HASH, BASE_URL, DEVICES, EVENT_CODE, PIN_ENCRYPTION_KEY, SESSION_SECRET } from './env';

// Tap the group-chat link.
export async function enter(page: Page, path = '/') {
  await page.goto(`${path}${path.includes('?') ? '&' : '?'}c=${EVENT_CODE}`);
}

// Pick a name on /join and set or enter a PIN.
// Waits for the server action's answer, so the next step cannot abort it mid-flight.
export async function join(page: Page, name: string, pin: string, opts: { setup?: boolean; confirm?: string } = {}) {
  await page.goto('/join');
  await page.getByRole('button', { name, exact: true }).click();
  if (opts.setup) {
    await page.getByLabel('New 4-digit PIN').fill(pin);
    await page.getByLabel('Type it again').fill(opts.confirm ?? pin);
  } else {
    await page.getByLabel('Your PIN').fill(pin);
  }
  await submitAction(page, opts.setup ? 'Set PIN' : 'Sign in');
  // A right PIN ends with a full page load away from /join (JoinForm.tsx), a wrong one with a
  // message. Wait for either, or the test's next goto races that page load and loses.
  await expect(async () => {
    const left = !new URL(page.url()).pathname.startsWith('/join');
    const said = await page.locator('form p[aria-live]').innerText({ timeout: 100 }).catch(() => '');
    expect(left || said.trim() !== '').toBe(true);
  }).toPass();
  await page.waitForLoadState();
}

// Signs a guest in without the /join form: stores their PIN and sets a signed session cookie.
// For tests about something else. Tests about joining use join(). The organizer gets an
// open 12-hour admin window, like after the admin PIN.
// Stores a guest PIN the way /join does, without a phone. Returns what signIn() needs.
export async function setPin(name: string, pin = '1234') {
  const pinEnc = encryptPin(pin, parseKey(PIN_ENCRYPTION_KEY));
  return { pinEnc, ...(await setGuestPin(name, pinEnc)) };
}

export async function signIn(page: Page, name: string, pin = '1234') {
  const { pinEnc, id, isAdmin } = await setPin(name, pin);
  const session = await signSession(
    isAdmin
      ? { guestId: id, pinVersion: pinFingerprint(ADMIN_PIN_HASH), adminUntil: Math.floor(Date.now() / 1000) + ADMIN_TTL }
      : { guestId: id, pinVersion: pinFingerprint(pinEnc), adminUntil: null },
    Buffer.from(SESSION_SECRET, 'base64'),
  );
  await page.context().addCookies([{ name: SESSION_COOKIE, value: session, url: BASE_URL }]);
  // An open page already holds the tab bar's prefetches from before sign-in, which redirect to
  // /join. Reload to drop them, as the real join form does when it refreshes the router.
  if (page.url().startsWith(BASE_URL)) await page.reload();
}

// The organizer uses the same form as any guest, with the 6-digit admin PIN.
export async function joinAsOrganizer(page: Page, pin: string) {
  await join(page, 'Dorian Raboy', pin);
}

// Clicks a form button and waits for the server action's POST to finish.
export async function submitAction(page: Page, button: string) {
  const done = page.waitForResponse((r) => r.request().method() === 'POST');
  await page.getByRole('button', { name: button }).click();
  await done;
}

export async function expectSignedInAs(page: Page, name: string | null) {
  await page.goto('/more');
  await expect(page.getByText(name ? `Signed in as ${name}.` : 'Not signed in yet.')).toBeVisible();
}

// A second phone: same device type, separate cookies.
export async function secondPhone(browser: Browser, testInfo: TestInfo): Promise<Page> {
  const device = DEVICES[testInfo.project.name as keyof typeof DEVICES];
  const context = await browser.newContext({ ...device, baseURL: BASE_URL });
  const page = await context.newPage();
  await enter(page);
  return page;
}
