import { expect, test } from '@playwright/test';
import { claimTriesAtOnce, resetPins, setBingoMode, setFailedAttempts } from './db';
import { enter, expectSignedInAs, join, secondPhone, setPin, signIn, submitAction } from './helpers';

test.beforeEach(async ({ page }) => {
  await resetPins();
  await enter(page);
});

test('the guest tabs ask a visitor to join first', { tag: '@one-device' }, async ({ page }) => {
  for (const path of ['/crawl', '/bingo', '/photos']) {
    await page.goto(path);
    await expect(page, path).toHaveURL(`/join?next=${encodeURIComponent(path)}`);
  }
});

test('the PIN box takes 4 digits for a guest and 6 for the organizer', { tag: '@one-device' }, async ({ page }) => {
  await page.goto('/join');
  await page.getByRole('button', { name: 'Alex Weirth', exact: true }).click();
  await expect(page.getByLabel('New 4-digit PIN')).toHaveAttribute('maxlength', '4');
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Dorian Raboy', exact: true }).click();
  await expect(page.getByLabel('Your PIN')).toHaveAttribute('maxlength', '6');
  await page.getByRole('button', { name: 'Back' }).click();

  // A guest with a PIN already: 4 digits too.
  await setPin('Benjamin Burton');
  await page.goto('/join');
  await page.getByRole('button', { name: 'Benjamin Burton', exact: true }).click();
  await expect(page.getByLabel('Your PIN')).toHaveAttribute('maxlength', '4');
});

test('first visit sets a PIN, and a mismatch is caught', async ({ page }) => {
  // The setup screen shows the simple copy.
  await page.goto('/join');
  await page.getByRole('button', { name: 'Alex Weirth', exact: true }).click();
  await expect(page.getByText('Pick a PIN for your profile.')).toBeVisible();

  await join(page, 'Alex Weirth', '1234', { setup: true, confirm: '4321' });
  await expect(page.getByText('The two PINs do not match.')).toBeVisible();

  await join(page, 'Alex Weirth', '1234', { setup: true });
  await expect(page).toHaveURL('/');
  await expectSignedInAs(page, 'Alex Weirth');
});

test('5 wrong PINs lock the name, even for the right PIN', async ({ browser }, testInfo) => {
  await setPin('Benjamin Burton', '2468');
  // Starts at 3 wrong tries. The 4th must not lock, the 5th must.
  await setFailedAttempts('Benjamin Burton', 3);

  const phone2 = await secondPhone(browser, testInfo);
  await join(phone2, 'Benjamin Burton', '0000');
  await expect(phone2.getByText('Wrong PIN.')).toBeVisible();
  await join(phone2, 'Benjamin Burton', '0000');
  await expect(phone2.getByText(/Too many wrong tries\. Try again in 10 minutes/)).toBeVisible();

  await join(phone2, 'Benjamin Burton', '2468');
  await expect(phone2.getByText(/Too many wrong tries/)).toBeVisible();
  await expectSignedInAs(phone2, null);
  await phone2.context().close();
});

// The message belongs to the name it was for. Back, then another name, starts clean.
test('a lock message does not follow to the next name', async ({ page }) => {
  await setPin('Benjamin Burton', '2468');
  await setPin('Chris Acosta', '1357');
  await setFailedAttempts('Benjamin Burton', 4);
  await join(page, 'Benjamin Burton', '0000');
  await expect(page.getByText(/Too many wrong tries/)).toBeVisible();

  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Chris Acosta', exact: true }).click();
  await expect(page.getByLabel('Your PIN')).toBeVisible();
  await expect(page.getByText(/Too many wrong tries/)).toHaveCount(0);
});

// The lock is checked and the try counted in one update, before the PIN is compared. A burst
// of parallel tries cannot all pass the check before the first wrong one counts.
test('parallel PIN tries cannot get past the lock', { tag: '@one-device' }, async () => {
  expect(await claimTriesAtOnce('claim_pin_try', 'Benjamin Burton', 20)).toBe(5);
  expect(await claimTriesAtOnce('claim_pin_try', 'Dorian Raboy', 30)).toBe(10);
  expect(await claimTriesAtOnce('claim_admin_try', 'Dorian Raboy', 30)).toBe(10);
  // Not the organizer: the admin re-prompt never counts a try.
  expect(await claimTriesAtOnce('claim_admin_try', 'Benjamin Burton', 3)).toBe(0);
});

test('/join?next= returns to the page that asked', async ({ page }) => {
  await page.goto('/join?next=/more');
  await page.getByRole('button', { name: 'Chris Acosta', exact: true }).click();
  await page.getByLabel('New 4-digit PIN').fill('1111');
  await page.getByLabel('Type it again').fill('1111');
  await submitAction(page, 'Set PIN');
  await expect(page).toHaveURL('/more');
});

// Tabs are client navigations (next/link), and Next.js keeps pages already seen alive but hidden.
// A tab tapped while signed out holds its redirect to /join. Once the guest joins, tapping it
// again must open the page, not replay that redirect.
test('a visitor sent to join by a tab can then open that tab', async ({ page }) => {
  await setBingoMode('open');
  await setPin('Chris Acosta', '1111');
  const tab = (name: RegExp) => page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name });
  await page.goto('/');
  // The tab bar's prefetches must land first: they hold the redirect to /join. Plan does not poll.
  await page.waitForLoadState('networkidle');
  await tab(/^Bingo/).click();
  await expect(page).toHaveURL('/join?next=%2Fbingo');
  await tab(/^Crawl/).click();
  await expect(page).toHaveURL('/join?next=%2Fcrawl');
  await page.getByRole('button', { name: 'Chris Acosta', exact: true }).click();
  await page.getByLabel('Your PIN').fill('1111');
  await submitAction(page, 'Sign in');
  await expect(page).toHaveURL('/crawl');

  await tab(/^Bingo/).click();
  await expect(page.getByRole('list', { name: 'Your bingo card' })).toBeVisible();
  await expect(page).toHaveURL('/bingo');
});

test('a signed-out guest joins straight from the Me tab', async ({ page }) => {
  await page.goto('/more');
  await page.getByRole('button', { name: 'Chris Acosta', exact: true }).click();
  await page.getByLabel('New 4-digit PIN').fill('1111');
  await page.getByLabel('Type it again').fill('1111');
  await submitAction(page, 'Set PIN');
  await expect(page).toHaveURL('/more');
  await expect(page.getByText('Signed in as Chris Acosta.')).toBeVisible();
});

// A browser drops a tab (%09) from a URL, so `/%09/evil.example` would be `//evil.example`.
// `//%25` and `//[` are not valid URLs, so parsing them throws.
for (const next of ['//evil.example', '/%09/evil.example', '//%25', '//[']) {
  test(`next=${next} cannot send a guest to another site`, async ({ page }) => {
    await page.goto(`/join?next=${next}`);
    await page.getByRole('button', { name: 'Chris Acosta', exact: true }).click();
    await page.getByLabel('New 4-digit PIN').fill('1111');
    await page.getByLabel('Type it again').fill('1111');
    await submitAction(page, 'Set PIN');
    await expect(page).toHaveURL('/');
  });
}

test('a signed-in phone can switch only to names that have a PIN', async ({ page }) => {
  await setPin('Chris Acosta', '1111');

  // Tab 1 opens the setup form for Benjamin Burton before the phone signs in.
  const tab1 = await page.context().newPage();
  await tab1.goto('/join');
  await tab1.getByRole('button', { name: 'Benjamin Burton', exact: true }).click();

  await signIn(page, 'Alex Weirth');
  await page.goto('/join');
  await expect(page.getByRole('button', { name: 'Chris Acosta', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Benjamin Burton', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Alex Weirth', exact: true })).toHaveCount(0);

  // The server refuses too, not only the list.
  await tab1.getByLabel('New 4-digit PIN').fill('2468');
  await tab1.getByLabel('Type it again').fill('2468');
  await submitAction(tab1, 'Set PIN');
  await expect(tab1.getByText('Only a phone that is not signed in can set up a new name.')).toBeVisible();

  await join(page, 'Chris Acosta', '1111');
  await expectSignedInAs(page, 'Chris Acosta');
});

test('the groom is the last name, centered when alone on the last row', async ({ page }) => {
  const grid = page.getByRole('list').filter({ has: page.getByRole('button', { name: 'Zach Luis', exact: true }) });
  const names = grid.getByRole('listitem');
  const centerOf = async (l: typeof grid) => {
    const box = (await l.boundingBox())!;
    return box.x + box.width / 2;
  };

  // Signed out, all 6 fixture names show: 2 full rows, so nothing is centered.
  await page.goto('/join');
  await expect(names).toHaveCount(6);
  await expect(names.last()).toHaveText('Zach Luis');
  expect(await centerOf(names.last())).toBeGreaterThan((await centerOf(grid)) + 50);

  // Signed in, only names with a PIN show, without your own: Dorian, Benjamin, Chris and Zach. Zach is alone on row 2.
  await setPin('Benjamin Burton');
  await setPin('Chris Acosta');
  await setPin('Zach Luis');
  await signIn(page, 'Alex Weirth');
  await page.goto('/join');
  await expect(names).toHaveCount(4);
  await expect(names.last()).toHaveText('Zach Luis');
  expect(Math.abs((await centerOf(names.last())) - (await centerOf(grid)))).toBeLessThan(2);
});

test('sign out on Me clears the session and shows the name grid', async ({ page }) => {
  await signIn(page, 'Alex Weirth');
  await page.goto('/more');
  // The first tap only asks, so a stray tap does not sign the guest out.
  await page.getByRole('button', { name: 'Sign out' }).click();
  await submitAction(page, 'Yes, sign out');
  await expect(page).toHaveURL('/more');
  await expect(page.getByText('Not signed in yet.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Alex Weirth', exact: true })).toBeVisible();
});

test('change PIN checks the current PIN and signs out other phones', async ({ page, browser }, testInfo) => {
  // A second phone starts signed out and signs in with the same PIN.
  await signIn(page, 'Alex Weirth');
  await expectSignedInAs(page, 'Alex Weirth');
  const phone2 = await secondPhone(browser, testInfo);
  await expectSignedInAs(phone2, null);
  await join(phone2, 'Alex Weirth', '1234');
  await expectSignedInAs(phone2, 'Alex Weirth');

  await page.goto('/more');
  await page.getByRole('link', { name: 'Change PIN' }).click();
  const fill = async (current: string, pin: string, confirm = pin) => {
    await page.getByLabel('Current PIN').fill(current);
    await page.getByLabel('New 4-digit PIN').fill(pin);
    await page.getByLabel('Type it again').fill(confirm);
    await submitAction(page, 'Change PIN');
  };

  await fill('1234', '5678', '8765');
  await expect(page.getByText('The two new PINs do not match.')).toBeVisible();
  await fill('0000', '5678');
  await expect(page.getByText('Wrong current PIN.')).toBeVisible();
  await fill('1234', '5678');
  await expect(page.getByText('Your PIN is changed.')).toBeVisible();

  // This phone stays signed in. The other phone is out, and only the new PIN works there.
  await expectSignedInAs(page, 'Alex Weirth');
  await expectSignedInAs(phone2, null);
  await join(phone2, 'Alex Weirth', '1234');
  await expect(phone2.getByText('Wrong PIN.')).toBeVisible();
  await join(phone2, 'Alex Weirth', '5678');
  await expectSignedInAs(phone2, 'Alex Weirth');
  await phone2.context().close();
});

test('a wrong current PIN counts toward the lock', async ({ page }) => {
  await signIn(page, 'Alex Weirth');
  await setFailedAttempts('Alex Weirth', 4);
  await page.goto('/more/pin');
  await page.getByLabel('Current PIN').fill('0000');
  await page.getByLabel('New 4-digit PIN').fill('5678');
  await page.getByLabel('Type it again').fill('5678');
  await submitAction(page, 'Change PIN');
  await expect(page.getByText(/Too many wrong tries/)).toBeVisible();
});

test('the organizer has no Change PIN', { tag: '@one-device' }, async ({ page }) => {
  await signIn(page, 'Dorian Raboy');
  await page.goto('/more');
  await expect(page.getByRole('link', { name: 'Switch guest' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Change PIN' })).toHaveCount(0);
});
