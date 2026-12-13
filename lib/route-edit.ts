// Checks the stop and challenge forms on Crawl admin's Route tab. The rules match what
// crawlRows checks in content/crawl.ts, so a row added on a phone looks like a seeded one.

import type { Category, ChallengeKind } from '../content/crawl.ts';
import { PLACEMENT_POINTS } from './crawl-rows.ts';

export const KINDS: { value: ChallengeKind; label: string }[] = [
  { value: 'award', label: 'Each team that does it' },
  { value: 'placement', label: 'Head to head 3/2/1' },
  { value: 'first', label: 'First team only' },
  { value: 'per_member', label: '+1 per member' },
];
// 'all_night' is never picked: it is what every anytime challenge is.
export const STOP_CATEGORIES: { value: Category; label: string }[] = [
  { value: 'bar_game', label: 'Bar game' },
  { value: 'drink', label: 'Drink' },
  { value: 'walk', label: 'Walk' },
];
export const ANYTIME = 'anytime';
const MAX_POINTS = 20;

type Fail = { error: string };
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

export type StopInput = { name: string; address: string; note: string | null };

export function parseStop(fields: { name: unknown; address: unknown; note: unknown }): StopInput | Fail {
  const name = text(fields.name);
  const address = text(fields.address);
  const note = text(fields.note);
  if (name === '' || name.length > 60) return { error: 'Give the stop a name, up to 60 characters.' };
  if (address === '' || address.length > 120) return { error: 'Give the stop an address, up to 120 characters.' };
  if (note.length > 160) return { error: 'Keep the note under 160 characters.' };
  return { name, address, note: note === '' ? null : note };
}

export type ChallengeInput = {
  stop_id: string | null;
  title: string;
  details: string | null;
  category: Category;
  kind: ChallengeKind;
  points: number;
  max_points: number | null;
  items: string[] | null;
};

// `stop` is a stop id or ANYTIME. `items` is one checklist item per line. Points are only
// read for 'award' and 'first', the cap only for 'per_member'.
export function parseChallenge(fields: {
  stop: unknown;
  title: unknown;
  details: unknown;
  category: unknown;
  kind: unknown;
  points: unknown;
  max: unknown;
  items: unknown;
}): ChallengeInput | Fail {
  const stop = text(fields.stop);
  if (stop === '') return { error: 'Pick a stop, or Anytime.' };
  const anytime = stop === ANYTIME;
  const title = text(fields.title);
  if (title === '' || title.length > 60) return { error: 'Give the challenge a title, up to 60 characters.' };
  const details = text(fields.details);
  if (details.length > 160) return { error: 'Keep the subtitle under 160 characters.' };
  const kind = KINDS.find((k) => k.value === fields.kind)?.value;
  if (!kind) return { error: 'Pick how it scores.' };
  const category = anytime ? 'all_night' : STOP_CATEGORIES.find((c) => c.value === fields.category)?.value;
  if (!category) return { error: 'Pick Bar game, Drink or Walk.' };

  const whole = (v: unknown) => {
    const n = Number(text(v));
    return Number.isInteger(n) && n >= 1 && n <= MAX_POINTS ? n : null;
  };
  let points = 1;
  let max: number | null = null;
  if (kind === 'award' || kind === 'first') {
    const n = whole(fields.points);
    if (n === null) return { error: `Points must be 1 to ${MAX_POINTS}.` };
    points = n;
  } else if (kind === 'placement') {
    points = PLACEMENT_POINTS[0];
  } else {
    max = whole(fields.max);
    if (max === null) return { error: `The most members must be 1 to ${MAX_POINTS}.` };
  }

  const items = text(fields.items)
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
  if (items.some((item) => item.length > 80)) return { error: 'Keep each checklist item under 80 characters.' };

  return {
    stop_id: anytime ? null : stop,
    title,
    details: details === '' ? null : details,
    category,
    kind,
    points,
    max_points: max,
    items: items.length > 0 ? items : null,
  };
}

// An id for a row added on the admin page. The prefix keeps it apart from content slugs, so
// a later content row can never take it.
export function adminId(title: string, random: string): string {
  const slug = title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 30);
  return `admin-${slug || 'row'}-${random}`;
}

// What a challenge pick says after its title.
export function badge(c: { kind: ChallengeKind; points: number; max: number | null }): string {
  if (c.kind === 'placement') return '3/2/1';
  if (c.kind === 'first') return `First +${c.points}`;
  if (c.kind === 'per_member') return `+1 each, max ${c.max}`;
  return `+${c.points}`;
}
