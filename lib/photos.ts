import type { Card } from '../content/itinerary';
import { currentCardIndex } from './itinerary';
import { pacificToUtc, TIME_ZONE } from './time';

// Pure gallery rules, shared by the server actions, the upload form and the tests.

export const BUCKET = 'photos';

// Dorian's upload switch on /admin/photos, the same three words as Bingo and Crawl. No clock:
// Dorian taps Open on Fri Dec 18 at 6:00 PM, and Locked when he wants uploads to stop.
// Hidden: no uploads yet, and the tab bar shows "Soon". Locked: no uploads, the gallery stays up.
export const UPLOAD_MODES = ['hidden', 'open', 'locked'] as const;
export type UploadMode = (typeof UPLOAD_MODES)[number];

// Values saved before the switch had these names.
const OLD_MODES = new Map<unknown, UploadMode>([
  ['auto', 'hidden'],
  ['closed', 'locked'],
]);

// The stored setting, or 'hidden' when it is missing or not a known mode.
export function parseUploadMode(value: unknown): UploadMode {
  return UPLOAD_MODES.find((m) => m === value) ?? OLD_MODES.get(value) ?? 'hidden';
}

// settings.uploads_blocked: guest ids the organizer stopped from uploading. Anything else
// (no row, a bad value) blocks nobody.
export function parseBlocked(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

// The new list after one Block or Allow tap. Setting, not flipping, so a double tap is harmless.
export function withBlocked(list: string[], guestId: string, blocked: boolean): string[] {
  const rest = list.filter((id) => id !== guestId);
  return blocked ? [...rest, guestId] : rest;
}


// Photos per pick. Each one gets two signed upload URLs, so this caps one call's work.
export const MAX_PER_UPLOAD = 20;

export const CAPTION_MAX = 140;

// One line, trimmed. Empty means no caption.
export function cleanCaption(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const line = value.replace(/\s+/g, ' ').trim().slice(0, CAPTION_MAX);
  return line || null;
}

// Every photo's two files live under the uploader's folder. The server picks the names,
// so savePhoto() can check that a guest only saves files it handed to them.
export function photoPaths(guestId: string, photoId: string): { path: string; thumbPath: string } {
  return { path: `${guestId}/${photoId}.jpg`, thumbPath: `${guestId}/${photoId}-thumb.jpg` };
}

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const PHOTO_PATH = new RegExp(`^(${UUID})/(${UUID})\\.jpg$`);

export const PHOTO_SIZES = ['thumb', 'full'] as const;
export type PhotoSize = (typeof PHOTO_SIZES)[number];

export const isPhotoId = (value: string) => new RegExp(`^${UUID}$`).test(value);
export const isPhotoSize = (value: string): value is PhotoSize => PHOTO_SIZES.some((s) => s === value);

// The app's own address for one photo file (app/(guest)/photos/[id]/[size]/route.ts). It never
// changes, so a phone downloads each file once and keeps it.
export const photoUrl = (photoId: string, size: PhotoSize) => `/photos/${photoId}/${size}`;

// The photo id, if `path` is a full-size path in this guest's folder and `thumbPath` is its pair.
export function ownedPhotoId(guestId: string, path: unknown, thumbPath: unknown): string | null {
  if (typeof path !== 'string' || typeof thumbPath !== 'string') return null;
  const match = PHOTO_PATH.exec(path);
  if (!match || match[1] !== guestId) return null;
  return photoPaths(guestId, match[2]).thumbPath === thumbPath ? match[2] : null;
}

// EXIF DateTimeOriginal, e.g. '2026:12:18 19:05:31'. It has no time zone. Photos are taken
// in Portland, so it is read as Pacific wall clock, whatever zone the phone browser is in.
export function exifToIso(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const match = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2})/.exec(raw.trim());
  if (!match) return null;
  const [, y, mo, d, h, mi] = match;
  // Some cameras write '0000:00:00 00:00:00' when the clock was never set.
  if (y === '0000' || mo === '00' || d === '00') return null;
  try {
    return new Date(pacificToUtc(`${y}-${mo}-${d}T${h}:${mi}`)).toISOString();
  } catch {
    return null;
  }
}

// An ISO time from the browser, or null. Anything else is dropped, not trusted.
export function cleanTakenAt(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

// Size that fits inside `max` on the long side (full size) or on the short side (thumbnail,
// so it still fills a square grid cell). Never scales up.
export function fitSize(
  width: number,
  height: number,
  max: number,
  side: 'long' | 'short',
): { width: number; height: number } {
  const edge = side === 'long' ? Math.max(width, height) : Math.min(width, height);
  const scale = Math.min(1, max / edge);
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

// Gallery tags are the itinerary cards' tags, in itinerary order. No free-text tags.
export function photoTags(cards: Card[]): string[] {
  return [...new Set(cards.map((c) => c.tag))];
}

// A tag from the list, or null for "no tag". Anything else is refused by the caller.
export function cleanTag(cards: Card[], value: unknown): string | null | undefined {
  if (value === null || value === '') return null;
  return typeof value === 'string' && photoTags(cards).includes(value) ? value : undefined;
}

// The tag pre-selected at upload: the card happening when the photo was taken, or, with no
// time taken, the card happening now. Outside every card (before, after or between): no tag.
// TBD cards have no times, so they are never pre-selected. The guest picks them by hand.
export function suggestTag(cards: Card[], takenAt: string | null, nowMs: number): string | null {
  const at = takenAt ? Date.parse(takenAt) : nowMs;
  const index = currentCardIndex(cards, at);
  return index === -1 ? null : cards[index].tag;
}

const timeFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  weekday: 'short',
  hour: 'numeric',
  minute: '2-digit',
});

// When the newest photo went up, for its card on Photos: 'Fri 9:42 PM'. A clock time, not
// "5 min ago", because Photos does not refresh on its own and an age would go stale.
export function photoTime(iso: string): string {
  return timeFormat.format(new Date(iso));
}

// The gallery shows this many photos, then "Show older photos" adds this many more. 20 rows of
// 3, about 4 phone screens.
export const GALLERY_PAGE = 60;

// A photo's place in the gallery: newest first, by time, then by id, so two photos saved in the
// same instant still have a fixed order. The last one shown is where the next page starts.
export type PhotoKey = { createdAt: string; id: string };

// For sort(): negative when `a` comes first (is newer).
export function newerFirst(a: PhotoKey, b: PhotoKey): number {
  const byTime = Date.parse(b.createdAt) - Date.parse(a.createdAt);
  if (byTime !== 0) return byTime;
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
}

// The page key a phone sends back, checked, because it goes into a database filter.
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/;
export function parsePhotoKey(value: unknown): PhotoKey | null {
  if (typeof value !== 'object' || value === null) return null;
  const { createdAt, id } = value as Record<string, unknown>;
  if (typeof createdAt !== 'string' || !TIMESTAMP.test(createdAt) || Number.isNaN(Date.parse(createdAt))) return null;
  if (typeof id !== 'string' || !isPhotoId(id)) return null;
  return { createdAt, id };
}

// The gallery after the server sends its first page again (after an upload, a delete, a hide):
// the new first page, then the older photos already on screen that come after its last one.
// A photo the new first page covers but left out was deleted, hidden or re-tagged, so it goes.
// When nothing comes after the first page, the first page is the whole gallery.
export function mergeGallery<P extends PhotoKey>(first: P[], firstMore: boolean, shown: P[]): P[] {
  const last = first.at(-1);
  if (!firstMore || !last) return first;
  return [...first, ...shown.filter((p) => newerFirst(p, last) > 0)];
}
