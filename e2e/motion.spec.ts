import { expect, test, type Page } from '@playwright/test';
import { resetBingo, resetPhotos, resetPins, seedPhoto, setPlanView, setUploadMode } from './db';
import { enter, signIn } from './helpers';

// The rest of the suite runs with Reduce Motion on, for steady screenshots. These run with
// motion on, so the animated paths (countdown, bingo flip and confetti, photo morph) still work.
test.use({ contextOptions: { reducedMotion: 'no-preference' } });

test.beforeEach(async ({ page }) => {
  await Promise.all([resetPins(), resetBingo(), resetPhotos(), setPlanView('before')]);
  await enter(page);
});

// The countdown tiles read as one timer; its label holds the time left.
const countdown = (page: Page) => page.getByRole('timer');

const shot = (page: Page, name: string) =>
  page.screenshot({ path: `test-results/screens/${test.info().project.name}-${name}.png` });

test.afterEach(() => setPlanView('before'));

test('the plan header counts down to the first card, then Plan goes live when Dorian taps Live', async ({ page }) => {
  // 4 h 12 min before the 7:00 PM dinner.
  await page.clock.setFixedTime(new Date('2026-12-18T14:48:00-08:00'));
  await page.goto('/');
  await expect(countdown(page)).toHaveAttribute('aria-label', 'Starts in 4h 12m');
  await expect(countdown(page).getByText('04', { exact: true })).toBeVisible();
  await expect(countdown(page).getByText('12', { exact: true })).toBeVisible();

  // The clock alone changes nothing: Dorian's Live does.
  await page.clock.setFixedTime(new Date('2026-12-18T19:01:00-08:00'));
  await page.reload();
  await expect(page.getByRole('region', { name: 'Happening now' })).toHaveCount(0);
  await setPlanView('live');
  await page.reload();
  // The weekend is live: Plan shows dinner big, and the countdown is gone.
  await expect(page.getByRole('region', { name: 'Happening now' }).getByRole('heading', { name: 'Dinner at Fogo de Chao' })).toBeVisible();
  await expect(countdown(page)).toHaveCount(0);
  await shot(page, 'plan-live');
});

test('a finished line glows and bursts confetti once, then the confetti clears', async ({ page }) => {
  await signIn(page, 'Alex Weirth');
  await page.goto('/bingo');
  const tiles = page.getByRole('list', { name: 'Your bingo card' }).getByRole('button');
  const confetti = page.locator('.animate-confetti');

  // The top row is tiles 0 to 4.
  for (let i = 0; i < 4; i++) await tiles.nth(i).click();
  await expect(confetti).toHaveCount(0);
  await tiles.nth(4).click();
  await expect(confetti.first()).toBeAttached();
  await page.waitForTimeout(350);
  await shot(page, 'bingo-line-confetti');
  for (let i = 0; i < 5; i++) await expect(tiles.nth(i)).toHaveClass(/\bglow\b/);
  await expect(tiles.nth(5)).not.toHaveClass(/\bglow\b/);
  await expect(confetti).toHaveCount(0, { timeout: 3_000 });
  await expect(page.getByText('Bingo! Find Dorian to check your card.')).toBeVisible();
});

test('a photo opens full size and closes with the morph', async ({ page }) => {
  // Uploads start hidden (no gallery), and other files on this worker leave them either way.
  await setUploadMode('open');
  const dataUrl = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 40, height: 30 });
    canvas.getContext('2d')!.fillRect(0, 0, 40, 30);
    return canvas.toDataURL('image/jpeg');
  });
  await seedPhoto('Benjamin Burton', Buffer.from(dataUrl.split(',')[1], 'base64'), { caption: 'Morph' });

  await signIn(page, 'Alex Weirth');
  await page.goto('/photos');
  // A new photo is both the card and a wall tile. Each one opens and closes the view.
  for (const region of ['Newest photo', 'More photos']) {
    const photo = page.getByRole('region', { name: region }).getByRole('button', { name: 'Photo by Benjamin Burton: Morph' });
    await photo.click();
    await expect(page.getByRole('dialog', { name: 'Photo by Benjamin Burton' })).toBeVisible();
    await page.getByRole('button', { name: 'Close' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(photo).toBeVisible();
  }
});
