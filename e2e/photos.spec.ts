import { expect, test, type Page } from '@playwright/test';
import { teaser } from '../content/photos';
import { fileExists, fileSize, filesOf, photosOf, resetPhotos, resetPins, seedFiles, seedPhoto, seedPhotoRows, setUploadBlocked, setUploadMode } from './db';
import { HOSTED, testDb } from './env';
import { enter, secondPhone, signIn, submitAction } from './helpers';

// The newest photo is both the card and a wall tile. Tests find photos on the wall, where every photo is.
const wall = (p: Page) => p.getByRole('region', { name: 'More photos' });

test.beforeEach(async ({ page }) => {
  // Open, so the upload tests can run any day. The switch test below sets its own.
  await Promise.all([resetPins(), resetPhotos(), setUploadMode('open'), setUploadBlocked([])]);
  await enter(page);
});

// A phone-camera-sized JPEG drawn in the browser, with an EXIF DateTimeOriginal added, so
// the upload has to resize it and read the time taken.
async function cameraPhoto(page: Page, name: string, color: string, taken: string) {
  const dataUrl = await page.evaluate((fill) => {
    const canvas = document.createElement('canvas');
    canvas.width = 3000;
    canvas.height = 2250;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, 3000, 2250);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(600, 500, 1800, 1250);
    return canvas.toDataURL('image/jpeg', 0.9);
  }, color);
  const jpeg = Buffer.from(dataUrl.split(',')[1], 'base64');
  return { name, mimeType: 'image/jpeg', buffer: withExifDate(jpeg, taken) };
}

// The picker turns on once the page is hydrated. A file set before that would be dropped.
async function pick(page: Page, files: Awaited<ReturnType<typeof cameraPhoto>>[]) {
  const picker = page.getByLabel('Add photos');
  await expect(picker).toBeEnabled();
  await picker.setInputFiles(files);
}

// Inserts a minimal EXIF block (IFD0 -> Exif IFD -> DateTimeOriginal) right after the JPEG's SOI.
function withExifDate(jpeg: Buffer, taken: string): Buffer {
  const tiff = Buffer.alloc(64);
  tiff.write('II', 0, 'ascii');
  tiff.writeUInt16LE(42, 2);
  tiff.writeUInt32LE(8, 4); // IFD0 at 8
  tiff.writeUInt16LE(1, 8);
  tiff.writeUInt16LE(0x8769, 10); // ExifIFDPointer, LONG, 1, at 26
  tiff.writeUInt16LE(4, 12);
  tiff.writeUInt32LE(1, 14);
  tiff.writeUInt32LE(26, 18);
  tiff.writeUInt32LE(0, 22);
  tiff.writeUInt16LE(1, 26);
  tiff.writeUInt16LE(0x9003, 28); // DateTimeOriginal, ASCII, 20 bytes, at 44
  tiff.writeUInt16LE(2, 30);
  tiff.writeUInt32LE(20, 32);
  tiff.writeUInt32LE(44, 36);
  tiff.writeUInt32LE(0, 40);
  tiff.write(`${taken}\0`, 44, 'ascii');
  const header = Buffer.from([0xff, 0xe1, 0, 0]);
  header.writeUInt16BE(2 + 6 + tiff.length, 2);
  return Buffer.concat([jpeg.subarray(0, 2), header, Buffer.from('Exif\0\0', 'ascii'), tiff, jpeg.subarray(2)]);
}

// The gallery shows 60 photos. "Show older photos" adds 60 more each tap. All seeded in the same
// instant, so the next page must start by id. A photo deleted from an older page leaves too.
test('Show older photos pages through the gallery 60 at a time', async ({ page }) => {
  await seedPhotoRows('Alex Weirth', 130);
  // The rows have no files. Answer their thumbnails at once, so 60 slow 500s on hosted do not
  // hold up the "Show older photos" request behind them (a browser opens ~6 connections to a host).
  await page.route('**/photos/*/thumb', (route) => route.fulfill({ status: 404 }));
  await signIn(page, 'Alex Weirth');
  await page.goto('/photos');
  const tiles = wall(page).getByRole('button', { name: /^Photo by Alex Weirth/ });
  const older = page.getByRole('button', { name: 'Show older photos' });
  // The counts cover every photo, not only the ones shown.
  await expect(page.getByText('130 photos · 1 person')).toBeVisible();
  await expect(tiles).toHaveCount(60);
  await older.click();
  await expect(tiles).toHaveCount(120);
  await older.click();
  await expect(tiles).toHaveCount(130);
  await expect(older).toHaveCount(0);

  await tiles.last().click();
  const dialog = page.getByRole('dialog', { name: 'Photo by Alex Weirth' });
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await submitAction(page, 'Yes, delete');
  await expect(dialog).toBeHidden();
  await expect(tiles).toHaveCount(129);
  await expect(page.getByText('129 photos · 1 person')).toBeVisible();
  expect(await photosOf('Alex Weirth')).toHaveLength(129);
});

// A bar with no signal: the request for upload URLs never reaches the server. The guest must
// see why, and the next tap must work.
test('a dropped request for upload URLs says so, and Upload again works', async ({ page }) => {
  await signIn(page, 'Alex Weirth');
  await page.goto('/photos');
  await pick(page, [await cameraPhoto(page, 'IMG_0001.JPG', '#2d4f9e', '2026:12:18 19:05:31')]);
  await expect(page.getByRole('button', { name: 'Upload photo' })).toBeEnabled();

  // Server actions POST to the page itself. Only the first one is dropped.
  let dropped = false;
  await page.route('**/photos', async (route) => {
    if (!dropped && route.request().method() === 'POST') {
      dropped = true;
      return route.abort('internetdisconnected');
    }
    return route.fallback();
  });
  await page.getByRole('button', { name: 'Upload photo' }).click();
  await expect(page.getByText('Upload stopped. Check your signal and tap Upload again.')).toBeVisible();

  await page.getByRole('button', { name: 'Upload photo' }).click();
  await expect(page.getByText('Photo added.')).toBeVisible({ timeout: 15_000 });
  expect(await photosOf('Alex Weirth')).toHaveLength(1);
});

// The full-size file went up, then the signal dropped before the thumbnail. Upload again uses
// the same two files, so the bucket never keeps a file without a photo.
test('a retry after a dropped thumbnail reuses the same files', async ({ page }) => {
  await signIn(page, 'Alex Weirth');
  await page.goto('/photos');
  await pick(page, [await cameraPhoto(page, 'IMG_0001.JPG', '#2d4f9e', '2026:12:18 19:05:31')]);
  await expect(page.getByRole('button', { name: 'Upload photo' })).toBeEnabled();

  let dropped = false;
  await page.route(/\/upload\/sign\/.*-thumb\.jpg/, async (route) => {
    if (dropped) return route.fallback();
    dropped = true;
    return route.abort('internetdisconnected');
  });
  await page.getByRole('button', { name: 'Upload photo' }).click();
  await expect(page.getByText('Upload stopped. Check your signal and tap Upload again.')).toBeVisible();
  expect(await filesOf('Alex Weirth')).toHaveLength(1);

  await page.getByRole('button', { name: 'Upload photo' }).click();
  await expect(page.getByText('Photo added.')).toBeVisible({ timeout: 15_000 });
  const [photo] = await photosOf('Alex Weirth');
  expect((await filesOf('Alex Weirth')).sort()).toEqual([photo.path, photo.thumb_path].map((p) => p.split('/')[1]).sort());
});

test('a guest uploads two tagged photos, and another guest sees them with name and caption', async ({ page, browser }, testInfo) => {
  // Two uploads, a second phone and a full-size image: close to 20 s on hosted.
  test.slow();
  await signIn(page, 'Alex Weirth');
  await page.getByRole('link', { name: 'Photos' }).click();
  await expect(page).toHaveURL('/photos');
  await expect(page.getByText('No photos yet.')).toBeVisible();

  await pick(page, [
    await cameraPhoto(page, 'IMG_0001.JPG', '#2d4f9e', '2026:12:18 19:05:31'),
    await cameraPhoto(page, 'IMG_0002.JPG', '#ff6b5e', '2026:12:18 21:40:00'),
  ]);
  await page.getByLabel('Caption for photo 1').fill('  Zach at   dinner ');
  // Tags pre-selected from the itinerary card at the time taken: 7:05 PM dinner, 9:40 PM crawl.
  await expect(page.getByLabel('Tag for photo 1')).toHaveValue('Dinner');
  await expect(page.getByLabel('Tag for photo 2')).toHaveValue('Crawl');
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-photos-picked.png` });
  await page.getByRole('button', { name: 'Upload 2 photos' }).click();
  await expect(page.getByText('2 photos added.')).toBeVisible({ timeout: 15_000 });

  // Saved with the EXIF time read as Pacific, and the caption cleaned to one line.
  const rows = await photosOf('Alex Weirth');
  expect(rows.map((r) => r.taken_at).sort()).toEqual(['2026-12-19T03:05:00+00:00', '2026-12-19T05:40:00+00:00']);
  expect(rows.map((r) => r.caption).sort()).toEqual(['Zach at dinner', null].sort());
  expect(rows.map((r) => r.tag).sort()).toEqual(['Crawl', 'Dinner']);
  // Resized on the phone: the 3000 px photo is under 1 MB, and the thumbnail is much smaller.
  const full = await fileSize(rows[0].path);
  const thumb = await fileSize(rows[0].thumb_path);
  expect(full).toBeLessThan(1_000_000);
  expect(thumb).toBeLessThan(full / 4);

  const guest = await secondPhone(browser, testInfo);
  await signIn(guest, 'Benjamin Burton', '5678');
  await guest.goto('/photos');
  const photo = wall(guest).getByRole('button', { name: 'Photo by Alex Weirth: Zach at dinner' });
  await expect(photo).toBeVisible();
  await expect(wall(guest).getByRole('button', { name: /^Photo by Alex Weirth/ })).toHaveCount(2);
  // The signed thumbnail URL loads, at thumbnail size (400 px on the short side).
  await expect.poll(() => photo.locator('img').evaluate((img: HTMLImageElement) => img.naturalHeight)).toBe(400);
  await guest.screenshot({ path: `test-results/screens/${testInfo.project.name}-photos.png` });

  // Filter by tag.
  const filter = guest.getByRole('navigation', { name: 'Filter by tag' });
  await filter.getByRole('link', { name: 'Crawl' }).click();
  await expect(guest).toHaveURL('/photos?tag=Crawl');
  await expect(wall(guest).getByRole('button', { name: /^Photo by Alex Weirth/ })).toHaveCount(1);
  await filter.getByRole('link', { name: 'Topgolf' }).click();
  await expect(guest.getByText('No Topgolf photos yet.')).toBeVisible();
  await guest.goto('/photos?tag=Nope');
  await expect(wall(guest).getByRole('button', { name: /^Photo by Alex Weirth/ })).toHaveCount(2);

  // Tap for full size.
  await photo.click();
  const dialog = guest.getByRole('dialog', { name: 'Photo by Alex Weirth' });
  await expect(dialog.getByRole('img', { name: 'Zach at dinner' })).toBeVisible();
  await expect.poll(() => dialog.getByRole('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(2000);
  // Not their photo: no Delete, and no organizer controls.
  await expect(dialog.getByRole('button', { name: 'Delete' })).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Hide' })).toHaveCount(0);
  await guest.screenshot({ path: `test-results/screens/${testInfo.project.name}-photo-full.png` });
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
  await guest.context().close();
});

test('the bucket is private: a file cannot be read without a signed URL', async ({ page }) => {
  await signIn(page, 'Alex Weirth');
  await page.goto('/photos');
  await pick(page, [await cameraPhoto(page, 'a.jpg', '#2d4f9e', '2026:12:18 19:05:31')]);
  await page.getByRole('button', { name: 'Upload photo' }).click();
  await expect(page.getByText('Photo added.')).toBeVisible({ timeout: 15_000 });

  const [row] = await photosOf('Alex Weirth');
  const res = await page.request.get(`${testDb().url}/storage/v1/object/public/photos/${row.path}`);
  expect(res.ok()).toBe(false);
});

test('photo files come from one fixed URL that the phone keeps, with the gallery rules', { tag: '@one-device' }, async ({ page, browser }, testInfo) => {
  const jpeg = (await cameraPhoto(page, 'x.jpg', '#2d4f9e', '2026:12:18 19:05:31')).buffer;
  const shown = await seedPhoto('Alex Weirth', jpeg, { caption: 'Shown' });
  const hidden = await seedPhoto('Alex Weirth', jpeg, { caption: 'Hidden one', hidden: true });

  // Not joined yet: refused, and the refusal is never kept.
  const anon = await page.request.get(`/photos/${shown.id}/thumb`);
  expect(anon.status()).toBe(401);
  expect(anon.headers()['cache-control']).toBe('no-store');

  await signIn(page, 'Benjamin Burton', '5678');
  await page.goto('/photos');
  const img = wall(page).getByRole('button', { name: 'Photo by Alex Weirth: Shown' }).locator('img');
  await expect(img).toHaveAttribute('src', `/photos/${shown.id}/thumb`);
  // Another load gives the same address, so the phone does not download it again.
  await page.reload();
  await expect(img).toHaveAttribute('src', `/photos/${shown.id}/thumb`);

  const res = await page.request.get(`/photos/${shown.id}/thumb`);
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toBe('image/jpeg');
  expect(res.headers()['cache-control']).toBe('private, max-age=31536000, immutable');
  expect((await res.body()).equals(jpeg)).toBe(true);
  expect((await page.request.get(`/photos/${shown.id}/full`)).status()).toBe(200);

  // A hidden photo, an unknown photo or size, and any photo while Photos is Hidden: not found.
  expect((await page.request.get(`/photos/${hidden.id}/thumb`)).status()).toBe(404);
  expect((await page.request.get(`/photos/${shown.id}/original`)).status()).toBe(404);
  expect((await page.request.get('/photos/00000000-0000-4000-8000-000000000000/thumb')).status()).toBe(404);
  expect((await page.request.get('/photos/nope/thumb')).status()).toBe(404);

  // Dorian still sees the hidden one, to unhide it.
  const dorian = await secondPhone(browser, testInfo);
  await signIn(dorian, 'Dorian Raboy');
  expect((await dorian.request.get(`/photos/${hidden.id}/thumb`)).status()).toBe(200);
  await dorian.context().close();

  await setUploadMode('hidden');
  expect((await page.request.get(`/photos/${shown.id}/thumb`)).status()).toBe(404);
});

test('Dorian hides, opens and locks uploads from the phone', async ({ page, browser }, testInfo) => {
  const guest = await secondPhone(browser, testInfo);
  await signIn(guest, 'Alex Weirth');

  await signIn(page, 'Dorian Raboy');
  await page.goto('/more');
  await page.getByRole('link', { name: 'Photos admin' }).click();
  await expect(page.getByRole('button', { name: 'Open', pressed: true })).toBeVisible();

  // Locked: no uploads, the gallery stays.
  await submitAction(page, 'Locked');
  await expect(page.getByRole('button', { name: 'Locked', pressed: true })).toBeVisible();
  await expect(page.getByText('Uploads are paused. Guests still see the gallery.')).toBeVisible();
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-photos-admin.png` });
  await guest.goto('/photos');
  await expect(guest.getByText('Uploads are paused.')).toBeVisible();
  await expect(guest.getByLabel('Add photos')).toHaveCount(0);
  // Locked is after the weekend, so no Soon pill.
  await expect(guest.getByRole('link', { name: 'Photos', exact: true })).toBeVisible();

  // Hidden: before the weekend. No uploads, and Photos gets its Soon pill.
  await submitAction(page, 'Hidden');
  await expect(page.getByRole('button', { name: 'Hidden', pressed: true })).toBeVisible();
  await guest.reload();
  await expect(guest.getByText('Photos open when the weekend starts.')).toBeVisible();
  await expect(guest.getByText(teaser)).toBeVisible();
  await expect(guest.getByText('All weekend')).toBeVisible();
  await expect(guest.getByLabel('Add photos')).toHaveCount(0);
  // Nothing of the gallery shows, like Bingo and Crawl before they open.
  await expect(guest.getByRole('navigation', { name: 'Filter by tag' })).toHaveCount(0);
  await expect(guest.getByText('No photos yet.')).toHaveCount(0);
  await expect(guest.getByRole('link', { name: 'Photos, opens soon' })).toBeVisible();
  await guest.screenshot({ path: `test-results/screens/${testInfo.project.name}-photos-hidden.png`, animations: 'disabled' });

  await submitAction(page, 'Open');
  await guest.reload();
  await expect(guest.getByLabel('Add photos')).toBeVisible();
  await expect(guest.getByRole('link', { name: 'Photos', exact: true })).toBeVisible();
  await guest.context().close();
});

test('Dorian blocks one guest from uploading and allows them again, and their photos stay up', async ({ page, browser }, testInfo) => {
  const jpeg = (await cameraPhoto(page, 'x.jpg', '#2d4f9e', '2026:12:18 19:05:31')).buffer;
  await seedPhoto('Alex Weirth', jpeg, { caption: 'Before the block' });
  const guest = await secondPhone(browser, testInfo);
  await signIn(guest, 'Alex Weirth');

  await signIn(page, 'Dorian Raboy');
  await page.goto('/admin/photos');
  // Organizers are not in the list, so Dorian cannot block himself.
  await page.getByText('Block a guest from uploading').click();
  await expect(page.getByRole('button', { name: 'Block Dorian Raboy' })).toHaveCount(0);
  await submitAction(page, 'Block Alex Weirth');
  await expect(page.getByRole('button', { name: 'Allow Alex Weirth' })).toBeVisible();
  await expect(page.getByText('Block a guest from uploading (1 blocked)')).toBeVisible();
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-photos-admin-block.png` });

  await guest.goto('/photos');
  // The same words as a paused upload, so the guest is not singled out.
  await expect(guest.getByText('Uploads are paused.')).toBeVisible();
  await expect(guest.getByLabel('Add photos')).toHaveCount(0);
  await expect(wall(guest).getByRole('button', { name: 'Photo by Alex Weirth: Before the block' })).toBeVisible();

  // Another guest can still upload.
  const other = await secondPhone(browser, testInfo);
  await signIn(other, 'Benjamin Burton', '5678');
  await other.goto('/photos');
  await expect(other.getByLabel('Add photos')).toBeVisible();
  await other.context().close();

  await submitAction(page, 'Allow Alex Weirth');
  await expect(page.getByRole('button', { name: 'Block Alex Weirth' })).toBeVisible();
  await guest.reload();
  await expect(guest.getByLabel('Add photos')).toBeVisible();
  await guest.context().close();
});

test('a guest deletes their own photo, files included, but not someone else\'s', async ({ page }) => {
  const jpeg = (await cameraPhoto(page, 'x.jpg', '#2d4f9e', '2026:12:18 19:05:31')).buffer;
  const mine = await seedPhoto('Alex Weirth', jpeg, { caption: 'Mine' });
  await seedPhoto('Benjamin Burton', jpeg, { caption: 'Theirs' });

  await signIn(page, 'Alex Weirth');
  await page.goto('/photos');
  await wall(page).getByRole('button', { name: 'Photo by Benjamin Burton: Theirs' }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Delete' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Close' }).click();

  await wall(page).getByRole('button', { name: 'Photo by Alex Weirth: Mine' }).click();
  const dialog = page.getByRole('dialog');
  // Two taps.
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await submitAction(page, 'Yes, delete');
  await expect(dialog).toBeHidden();
  await expect(wall(page).getByRole('button', { name: 'Photo by Alex Weirth: Mine' })).toHaveCount(0);
  await expect(wall(page).getByRole('button', { name: 'Photo by Benjamin Burton: Theirs' })).toBeVisible();
  expect(await fileExists(mine.path)).toBe(false);
  expect(await fileExists(mine.thumbPath)).toBe(false);
});

test('Dorian hides a photo and changes its tag, and guests stop seeing it', async ({ page, browser }, testInfo) => {
  const jpeg = (await cameraPhoto(page, 'x.jpg', '#ff6b5e', '2026:12:18 19:05:31')).buffer;
  await seedPhoto('Alex Weirth', jpeg, { caption: 'Blurry', tag: 'Dinner' });

  await signIn(page, 'Dorian Raboy');
  await page.goto('/photos');
  await wall(page).getByRole('button', { name: 'Photo by Alex Weirth: Blurry' }).click();
  const dialog = page.getByRole('dialog');
  const changed = page.waitForResponse((r) => r.request().method() === 'POST');
  await dialog.getByLabel('Tag').selectOption('Pub');
  await changed;
  await expect(dialog.getByText('· Pub')).toBeVisible();
  await submitAction(page, 'Hide');
  await expect(dialog.getByRole('button', { name: 'Unhide' })).toBeVisible();
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-photo-admin-controls.png` });
  await dialog.getByRole('button', { name: 'Close' }).click();
  // Dorian still sees it, marked, so he can unhide it.
  const hiddenTile = wall(page).getByRole('button', { name: 'Photo by Alex Weirth: Blurry, hidden' });
  await expect(hiddenTile).toBeVisible();
  // The "Hidden" badge fits on a small square tile.
  await hiddenTile.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-photos-hidden-tile.png` });
  expect((await photosOf('Alex Weirth'))[0]).toMatchObject({ tag: 'Pub', hidden: true });

  const guest = await secondPhone(browser, testInfo);
  await signIn(guest, 'Benjamin Burton', '5678');
  await guest.goto('/photos');
  await expect(guest.getByText('No photos yet.')).toBeVisible();
  await guest.context().close();
});

test('Dorian clears every test photo from Photos admin', async ({ page }) => {
  const jpeg = (await cameraPhoto(page, 'x.jpg', '#2d4f9e', '2026:12:18 19:05:31')).buffer;
  const a = await seedPhoto('Alex Weirth', jpeg, { caption: 'Test 1' });
  await seedPhoto('Benjamin Burton', jpeg, { caption: 'Test 2', hidden: true });

  await signIn(page, 'Dorian Raboy');
  await page.goto('/admin/photos');
  await expect(page.getByText('2 photos in the gallery, 1 hidden.')).toBeVisible();
  await page.getByText('Delete all photos').click();
  await submitAction(page, 'Yes, delete all 2');
  await expect(page.getByText('0 photos in the gallery.')).toBeVisible();
  expect(await fileExists(a.path)).toBe(false);
  await page.goto('/photos');
  await expect(page.getByText('No photos yet.')).toBeVisible();
});

// Storage lists 1000 names per call, and a guest folder holds 2 files per photo. The rest must
// go too. iPhone only, and the taps are covered above. Local only: the local stack runs the same
// Storage version as hosted, so the 1000-name limit is the same, and 1001 uploads to hosted
// Storage hit its rate limit (429 SlowDown) before the test reaches the app.
test('Delete all photos empties a folder past 1000 files', { tag: '@one-device' }, async ({ page }) => {
  test.skip(HOSTED, 'Hosted Storage rate-limits the 1001 setup uploads. The local stack covers this.');
  test.setTimeout(120_000);
  await seedFiles('Alex Weirth', 1001);
  await seedPhoto('Alex Weirth', (await cameraPhoto(page, 'x.jpg', '#2d4f9e', '2026:12:18 19:05:31')).buffer);

  await signIn(page, 'Dorian Raboy');
  await page.goto('/admin/photos');
  await page.getByText('Delete all photos').click();
  await submitAction(page, 'Yes, delete all 1');
  await expect(page.getByText('0 photos in the gallery.')).toBeVisible();
  expect(await filesOf('Alex Weirth')).toEqual([]);
});

test('the roll: newest photo as a big card, tag counts, a wall, and the add button above the tab bar', async ({ page }, testInfo) => {
  const colors = ['#ff8a5c', '#5b7cff', '#7b45e0', '#ffb347', '#3fa0a0', '#ff6b5e', '#c3cad6', '#b4407a'];
  const jpegs = await page.evaluate((fills) =>
    fills.map((fill, i) => {
      const canvas = Object.assign(document.createElement('canvas'), { width: i % 2 ? 400 : 533, height: i % 2 ? 533 : 400 });
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = fill;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg').split(',')[1];
    }),
  colors);
  // Oldest first, so "Newest" ends up first.
  for (const [i, b64] of jpegs.entries()) {
    const by = i % 2 ? 'Benjamin Burton' : 'Alex Weirth';
    await seedPhoto(by, Buffer.from(b64, 'base64'), { caption: i === 7 ? 'Newest' : undefined, tag: i < 3 ? 'Dinner' : 'Crawl' });
  }

  await signIn(page, 'Alex Weirth');
  await page.goto('/photos');
  await expect(page.getByRole('heading', { name: 'Photos', exact: true })).toBeVisible();
  await expect(page.getByText('8 photos · 2 people')).toBeVisible();

  // The newest is the big card, with the time it went up. Every photo is on the wall too.
  const hero = page.getByRole('region', { name: 'Newest photo' }).getByRole('button');
  await expect(hero).toHaveCount(1);
  await expect(hero).toHaveAccessibleName('Photo by Benjamin Burton: Newest');
  await expect(hero).toContainText(/(Sun|Mon|Tue|Wed|Thu|Fri|Sat) \d{1,2}:\d{2} (AM|PM)/);
  await expect(wall(page).getByRole('button')).toHaveCount(8);

  // Counts on the chips, left out of the link names.
  const filter = page.getByRole('navigation', { name: 'Filter by tag' });
  await expect(filter.getByRole('link', { name: 'Dinner', exact: true })).toContainText('3');
  await expect(filter.getByRole('link', { name: 'Crawl', exact: true })).toContainText('5');

  // The add button sits above the tab bar, at both phone widths.
  const add = page.locator('label', { hasText: 'Add photos' });
  for (const width of [393, 375]) {
    // Width only. Changing the height too can leave WebKit's tab bar at the old height for a
    // while, so it and the button disagree about where the bottom is.
    await page.setViewportSize({ width, height: page.viewportSize()!.height });
    // Polled: right after a resize the layout may not have settled.
    await expect
      .poll(async () => {
        const button = (await add.boundingBox())!;
        const tabBar = (await page.getByRole('navigation', { name: 'Main' }).boundingBox())!;
        return button.y + button.height <= tabBar.y && button.x + button.width <= width;
      })
      .toBe(true);
    await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-roll-${width}.png` });
  }

  // The last photo on the wall scrolls clear of the add button.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  // The wall's thumbnails load lazily. Wait for them before the shot.
  await expect
    .poll(() => page.getByRole('region', { name: 'More photos' }).locator('img').evaluateAll((imgs: HTMLImageElement[]) => imgs.every((i) => i.complete && i.naturalWidth > 0)))
    .toBe(true);
  await expect
    .poll(async () => {
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      const last = (await page.getByRole('region', { name: 'More photos' }).boundingBox())!;
      return last.y + last.height <= (await add.boundingBox())!.y;
    })
    .toBe(true);
  await page.screenshot({ path: `test-results/screens/${testInfo.project.name}-roll-end.png` });

  // With a tag chosen, the guest is browsing: no card, only that tag on the wall.
  await page.goto('/photos?tag=Crawl');
  await expect(wall(page).getByRole('button')).toHaveCount(5);
  await expect(page.getByRole('region', { name: 'Newest photo' })).toHaveCount(0);
});

test('an older photo is still the big card, with its exact upload time', { tag: '@one-device' }, async ({ page }) => {
  const dataUrl = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 40, height: 30 });
    canvas.getContext('2d')!.fillRect(0, 0, 40, 30);
    return canvas.toDataURL('image/jpeg');
  });
  // Fri Dec 18, 9:42 PM Pacific.
  await seedPhoto('Benjamin Burton', Buffer.from(dataUrl.split(',')[1], 'base64'), { caption: 'Old one', created_at: '2026-12-19T05:42:00Z' });

  await signIn(page, 'Alex Weirth');
  await page.goto('/photos');
  const hero = page.getByRole('region', { name: 'Newest photo' }).getByRole('button', { name: 'Photo by Benjamin Burton: Old one' });
  await expect(hero).toContainText('Fri 9:42 PM');
  await expect(wall(page).getByRole('button', { name: 'Photo by Benjamin Burton: Old one' })).toBeVisible();
});
