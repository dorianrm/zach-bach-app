import { describe, expect, it } from 'vitest';
import { cards, type Card } from '../content/itinerary';
import {
  cleanCaption,
  cleanTag,
  cleanTakenAt,
  exifToIso,
  fitSize,
  isPhotoId,
  isPhotoSize,
  ownedPhotoId,
  parseBlocked,
  parseUploadMode,
  photoPaths,
  photoTags,
  photoTime,
  photoUrl,
  suggestTag,
  withBlocked,
} from './photos';
import { pacificToUtc } from './time';

const GUEST = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const PHOTO = '33333333-3333-4333-8333-333333333333';

describe('parseUploadMode', () => {
  it('reads the three modes', () => {
    expect(parseUploadMode('hidden')).toBe('hidden');
    expect(parseUploadMode('open')).toBe('open');
    expect(parseUploadMode('locked')).toBe('locked');
  });

  it('reads the old Auto as Hidden and the old Closed as Locked', () => {
    expect(parseUploadMode('auto')).toBe('hidden');
    expect(parseUploadMode('closed')).toBe('locked');
  });

  it("reads a missing or unknown setting as 'hidden', so uploads never open by mistake", () => {
    expect(parseUploadMode(undefined)).toBe('hidden');
    expect(parseUploadMode('true')).toBe('hidden');
    expect(parseUploadMode(true)).toBe('hidden');
    expect(parseUploadMode('toString')).toBe('hidden');
  });
});

describe('upload block list', () => {
  it('reads a missing or bad setting as nobody blocked', () => {
    expect(parseBlocked(undefined)).toEqual([]);
    expect(parseBlocked('x')).toEqual([]);
    expect(parseBlocked([GUEST, 3, null])).toEqual([GUEST]);
  });

  it('blocks and allows one guest without touching the others', () => {
    expect(withBlocked([], GUEST, true)).toEqual([GUEST]);
    expect(withBlocked([GUEST], GUEST, true)).toEqual([GUEST]);
    expect(withBlocked([GUEST, OTHER], GUEST, false)).toEqual([OTHER]);
    expect(withBlocked([OTHER], GUEST, false)).toEqual([OTHER]);
  });
});

describe('photoUrl', () => {
  it('is the same address on every call, so a phone keeps the file', () => {
    expect(photoUrl(PHOTO, 'thumb')).toBe(`/photos/${PHOTO}/thumb`);
    expect(photoUrl(PHOTO, 'full')).toBe(photoUrl(PHOTO, 'full'));
  });

  it('accepts only a photo id and a known size', () => {
    expect(isPhotoId(PHOTO)).toBe(true);
    expect(isPhotoId(`${PHOTO}/x`)).toBe(false);
    expect(isPhotoId('nope')).toBe(false);
    expect(isPhotoSize('thumb')).toBe(true);
    expect(isPhotoSize('full')).toBe(true);
    expect(isPhotoSize('original')).toBe(false);
  });
});

describe('ownedPhotoId', () => {
  const { path, thumbPath } = photoPaths(GUEST, PHOTO);

  it('accepts the pair the server handed out', () => {
    expect(ownedPhotoId(GUEST, path, thumbPath)).toBe(PHOTO);
  });

  it("rejects another guest's files", () => {
    expect(ownedPhotoId(OTHER, path, thumbPath)).toBeNull();
  });

  it('rejects a mismatched thumbnail, path tricks and non-strings', () => {
    expect(ownedPhotoId(GUEST, path, photoPaths(GUEST, OTHER).thumbPath)).toBeNull();
    expect(ownedPhotoId(GUEST, thumbPath, thumbPath)).toBeNull();
    expect(ownedPhotoId(GUEST, `${GUEST}/../${OTHER}/${PHOTO}.jpg`, thumbPath)).toBeNull();
    expect(ownedPhotoId(GUEST, `x${path}`, thumbPath)).toBeNull();
    expect(ownedPhotoId(GUEST, undefined, thumbPath)).toBeNull();
  });
});

describe('exifToIso', () => {
  it('reads EXIF time as Pacific wall clock', () => {
    expect(exifToIso('2026:12:18 19:05:31')).toBe('2026-12-19T03:05:00.000Z');
  });

  it('returns null for missing or broken values', () => {
    expect(exifToIso(undefined)).toBeNull();
    expect(exifToIso('0000:00:00 00:00:00')).toBeNull();
    expect(exifToIso('yesterday')).toBeNull();
  });
});

describe('cleanCaption and cleanTakenAt', () => {
  it('keeps one trimmed line of up to 140 characters', () => {
    expect(cleanCaption('  Zach\nat   the bar ')).toBe('Zach at the bar');
    expect(cleanCaption('x'.repeat(200))).toHaveLength(140);
    expect(cleanCaption('   ')).toBeNull();
    expect(cleanCaption(42)).toBeNull();
  });

  it('keeps a real time and drops anything else', () => {
    expect(cleanTakenAt('2026-12-19T03:05:00.000Z')).toBe('2026-12-19T03:05:00.000Z');
    expect(cleanTakenAt('nope')).toBeNull();
    expect(cleanTakenAt(null)).toBeNull();
  });
});

describe('fitSize', () => {
  it('fits the long side for full size', () => {
    expect(fitSize(4032, 3024, 2000, 'long')).toEqual({ width: 2000, height: 1500 });
    expect(fitSize(3024, 4032, 2000, 'long')).toEqual({ width: 1500, height: 2000 });
  });

  it('fits the short side for thumbnails', () => {
    expect(fitSize(4032, 3024, 400, 'short')).toEqual({ width: 533, height: 400 });
  });

  it('never scales up', () => {
    expect(fitSize(300, 200, 2000, 'long')).toEqual({ width: 300, height: 200 });
  });
});

describe('tags', () => {
  const iso = (local: string) => new Date(pacificToUtc(local)).toISOString();
  const NOW = pacificToUtc('2026-12-18T20:00');

  it('lists the itinerary tags once each, in order', () => {
    expect(photoTags(cards)).toEqual(['Dinner', 'Crawl', 'Topgolf', 'Pub', 'Airsoft']);
  });

  it('pre-selects the card that matches the time taken', () => {
    expect(suggestTag(cards, iso('2026-12-18T19:00'), NOW)).toBe('Dinner');
    expect(suggestTag(cards, iso('2026-12-18T20:59'), NOW)).toBe('Dinner');
    expect(suggestTag(cards, iso('2026-12-18T21:15'), NOW)).toBe('Crawl');
    expect(suggestTag(cards, iso('2026-12-19T00:45'), NOW)).toBe('Crawl');
    expect(suggestTag(cards, iso('2026-12-19T13:00'), NOW)).toBe('Topgolf');
    expect(suggestTag(cards, iso('2026-12-19T19:00'), NOW)).toBe('Pub');
    expect(suggestTag(cards, iso('2026-12-19T21:00'), NOW)).toBe('Airsoft');
  });

  it('with no time taken, uses the card happening at upload time', () => {
    expect(suggestTag(cards, null, pacificToUtc('2026-12-18T22:00'))).toBe('Crawl');
    expect(suggestTag(cards, null, pacificToUtc('2026-12-19T15:00'))).toBeNull();
  });

  it('gives no tag outside the weekend or between cards', () => {
    expect(suggestTag(cards, iso('2026-12-10T19:30'), NOW)).toBeNull();
    expect(suggestTag(cards, iso('2026-12-18T18:30'), NOW)).toBeNull();
    expect(suggestTag(cards, iso('2026-12-18T21:10'), NOW)).toBeNull();
    expect(suggestTag(cards, iso('2026-12-19T10:00'), NOW)).toBeNull();
    expect(suggestTag(cards, iso('2026-12-20T09:00'), NOW)).toBeNull();
  });

  it('a card with no end runs until the next card starts', () => {
    const open: Card[] = [
      { day: 'fri', title: 'A', start: '2026-12-18T19:00', tag: 'A' },
      { day: 'fri', title: 'B', start: '2026-12-18T22:00', end: '2026-12-18T23:00', tag: 'B' },
    ];
    expect(suggestTag(open, iso('2026-12-18T21:59'), NOW)).toBe('A');
    expect(suggestTag(open, iso('2026-12-18T23:00'), NOW)).toBeNull();
  });

  it('accepts only list tags, and empty as no tag', () => {
    expect(cleanTag(cards, 'Pub')).toBe('Pub');
    expect(cleanTag(cards, '')).toBeNull();
    expect(cleanTag(cards, null)).toBeNull();
    expect(cleanTag(cards, 'pub')).toBeUndefined();
    expect(cleanTag(cards, 'Strip club')).toBeUndefined();
    expect(cleanTag(cards, 3)).toBeUndefined();
  });
});

describe('photoTime', () => {
  it('shows the Pacific day and clock time', () => {
    expect(photoTime('2026-12-19T05:42:00Z')).toBe('Fri 9:42 PM');
    expect(photoTime('2026-12-19T20:05:00Z')).toBe('Sat 12:05 PM');
  });
});
