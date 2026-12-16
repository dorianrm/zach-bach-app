import type { Card, Day } from '../content/itinerary';
import { formatClock, pacificToUtc, utcToPacific } from './time';

// Index of the card happening at `nowMs`, or -1.
// A card with no end is "now" until the next card starts.
export function currentCardIndex(cards: Card[], nowMs: number): number {
  const timed = cards
    .map((card, index) => ({ card, index, start: card.start ? pacificToUtc(card.start) : null }))
    .filter((c): c is typeof c & { start: number } => c.start !== null)
    .sort((a, b) => a.start - b.start);

  for (let i = 0; i < timed.length; i++) {
    const { card, index, start } = timed[i];
    const end = card.end ? pacificToUtc(card.end) : (timed[i + 1]?.start ?? Infinity);
    if (nowMs >= start && nowMs < end) return index;
  }
  return -1;
}

export type CardStatus = 'done' | 'now' | 'upcoming';

// Where each card stands at `nowMs`, in content order (which is time order).
// A timed card is done once it ends (no end: once the next timed card starts).
// A TBD card has no time, so it is done once any later card is done or happening.
export function cardStatuses(cards: Card[], nowMs: number): CardStatus[] {
  const current = currentCardIndex(cards, nowMs);
  const starts = cards.map((c) => (c.start ? pacificToUtc(c.start) : null));
  const ends = cards.map((c, i) => {
    if (c.end) return pacificToUtc(c.end);
    if (starts[i] === null) return null;
    const later = starts.slice(i + 1).find((s) => s !== null && s > starts[i]!);
    return later ?? Infinity;
  });
  const timedStatus: (CardStatus | null)[] = cards.map((_, i) => {
    if (i === current) return 'now';
    if (starts[i] === null) return null;
    return ends[i]! <= nowMs ? 'done' : 'upcoming';
  });
  return timedStatus.map((status, i) => {
    if (status) return status;
    const laterMoved = timedStatus.slice(i + 1).some((s) => s === 'done' || s === 'now');
    return laterMoved ? 'done' : 'upcoming';
  });
}

// The live weekend: from the first card's start to the last card's end (or its start).
export function weekendWindow(cards: Card[]): { startMs: number; endMs: number } {
  const starts = cards.flatMap((c) => (c.start ? [pacificToUtc(c.start)] : []));
  const ends = cards.flatMap((c) => (c.end ? [pacificToUtc(c.end)] : c.start ? [pacificToUtc(c.start)] : []));
  return { startMs: Math.min(...starts), endMs: Math.max(...ends) };
}

// A card's time as one line: '7:00 PM to 9:30', '9:30 PM to ~1:00 AM', 'afternoon', 'TBD'.
export function timeRange(card: Card): string {
  if (!card.start) return card.timeHint ?? 'TBD';
  const start = formatClock(card.start);
  if (!card.end) return `${start.clock} ${start.period}`;
  const end = formatClock(card.end);
  const endPeriod = end.period !== start.period ? ` ${end.period}` : '';
  return `${start.clock} ${start.period} to ${card.endApprox ? '~' : ''}${end.clock}${endPeriod}`;
}

// The organizer's Plan view switch (settings.plan_view). 'auto' follows the phone's clock.
export const PLAN_VIEWS = ['auto', 'live', 'before'] as const;
export type PlanView = (typeof PLAN_VIEWS)[number];

export function parsePlanView(value: unknown): PlanView {
  return PLAN_VIEWS.find((v) => v === value) ?? 'auto';
}

// Whether Plan shows the live view. Auto: from the first start to the last end. `nowMs` is
// null before the page script runs, which counts as not live.
export function showsLive(view: PlanView, nowMs: number | null, window: { startMs: number; endMs: number }): boolean {
  if (view === 'live') return true;
  if (view === 'before') return false;
  return nowMs !== null && nowMs >= window.startMs && nowMs < window.endMs;
}

// The organizer's itinerary edits (settings.itinerary_edits), keyed by card tag. An edit
// replaces all four fields of that card. Null clears one: no start means TBD again.
export type CardEdit = { start: string | null; end: string | null; place: string | null; address: string | null };
export type ItineraryEdits = { updatedAt: string | null; cards: Record<string, CardEdit> };

export const NO_EDITS: ItineraryEdits = { updatedAt: null, cards: {} };

// The date each day's cards start on. An edited start must stay on its card's day.
export const DAY_DATES: Record<Day, string> = { fri: '2026-12-18', sat: '2026-12-19' };

// 'YYYY-MM-DDTHH:mm', the format of content times and of a phone's datetime-local field.
const LOCAL = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/;
const PLACE_MAX = 120;

const isLocal = (v: unknown): v is string => typeof v === 'string' && LOCAL.test(v);
const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= PLACE_MAX;

// The stored edits, or none. A malformed card entry is dropped, so a bad row never breaks Plan.
export function parseEdits(value: unknown): ItineraryEdits {
  if (typeof value !== 'object' || value === null) return NO_EDITS;
  const { updatedAt, cards } = value as Record<string, unknown>;
  if (typeof cards !== 'object' || cards === null) return NO_EDITS;
  const parsed: Record<string, CardEdit> = {};
  for (const [tag, raw] of Object.entries(cards)) {
    if (typeof raw !== 'object' || raw === null) continue;
    const { start, end, place, address } = raw as Record<string, unknown>;
    const ok =
      (start === null || isLocal(start)) &&
      (end === null || isLocal(end)) &&
      (place === null || isText(place)) &&
      (address === null || isText(address));
    if (ok) parsed[tag] = { start, end, place, address } as CardEdit;
  }
  return { updatedAt: isLocal(updatedAt) ? updatedAt : null, cards: parsed };
}

// One trimmed line, or null when blank.
function line(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  return value.replace(/\s+/g, ' ').trim() || null;
}

// Checks the four form fields for one card. Blank fields clear. The start must fall on the
// card's day, and the end must come after it. An end needs a start.
// `itinerary` is what guests see now (edits applied). The start must stay between the timed
// cards around this one, because Plan lists cards in content order and treats it as time order.
export function validateEdit(
  card: Card,
  input: { start: unknown; end: unknown; place: unknown; address: unknown },
  itinerary: Card[],
): { edit: CardEdit } | { error: string } {
  const start = line(input.start);
  const end = line(input.end);
  const place = line(input.place);
  const address = line(input.address);
  if (start !== null && !isLocal(start)) return { error: 'The start time is not a valid time.' };
  if (end !== null && !isLocal(end)) return { error: 'The end time is not a valid time.' };
  if (end !== null && start === null) return { error: 'Add a start time, or clear the end.' };
  if (start !== null && !start.startsWith(DAY_DATES[card.day])) {
    return { error: `The start must be on ${card.day === 'fri' ? 'Friday, Dec 18' : 'Saturday, Dec 19'}.` };
  }
  if (start !== null && end !== null && pacificToUtc(end) <= pacificToUtc(start)) {
    return { error: 'The end must come after the start.' };
  }
  if (start !== null) {
    const out = outOfOrder(card.tag, pacificToUtc(start), itinerary);
    if (out) return { error: out };
  }
  if ((place && place.length > PLACE_MAX) || (address && address.length > PLACE_MAX)) {
    return { error: `Keep the place and address under ${PLACE_MAX} characters.` };
  }
  return { edit: { start, end, place, address } };
}

// Why a start at `startMs` would put the card out of order, or null. Equal starts are fine.
function outOfOrder(tag: string, startMs: number, itinerary: Card[]): string | null {
  const index = itinerary.findIndex((c) => c.tag === tag);
  const timed = (c: Card): c is Card & { start: string } => c.start !== undefined;
  const before = itinerary.slice(0, index).findLast(timed);
  const after = itinerary.slice(index + 1).find(timed);
  const at = (c: Card & { start: string }) => {
    const { clock, period } = formatClock(c.start);
    return `${c.title} (${clock} ${period})`;
  };
  if (before && startMs < pacificToUtc(before.start)) return `This would start before ${at(before)}. Move that one first.`;
  if (after && startMs > pacificToUtc(after.start)) return `This would start after ${at(after)}. Move that one first.`;
  return null;
}

// True when an edit matches the content card, so saving it is the same as a reset.
export function sameAsContent(card: Card, edit: CardEdit): boolean {
  return (
    edit.start === (card.start ?? null) &&
    edit.end === (card.end ?? null) &&
    edit.place === (card.place ?? null) &&
    edit.address === (card.address ?? null)
  );
}

// The edits after saving (or, with null, resetting) one card. `nowMs` stamps the change.
export function withEdit(edits: ItineraryEdits, tag: string, edit: CardEdit | null, nowMs: number): ItineraryEdits {
  const rest = Object.fromEntries(Object.entries(edits.cards).filter(([t]) => t !== tag));
  return { updatedAt: utcToPacific(nowMs), cards: edit ? { ...rest, [tag]: edit } : rest };
}

// The itinerary guests see: content cards with the organizer's edits on top.
export function applyEdits(cards: Card[], edits: ItineraryEdits): Card[] {
  return cards.map((card) => {
    const edit = edits.cards[card.tag];
    if (!edit) return card;
    return {
      ...card,
      start: edit.start ?? undefined,
      end: edit.end ?? undefined,
      place: edit.place ?? undefined,
      address: edit.address ?? undefined,
    };
  });
}

// The "Updated" stamp: the content's, or the last edit's when that is later.
export function itineraryUpdated(contentUpdated: string, edits: ItineraryEdits): string {
  if (!edits.updatedAt) return contentUpdated;
  return pacificToUtc(edits.updatedAt) > pacificToUtc(contentUpdated) ? edits.updatedAt : contentUpdated;
}

// The card's 'Bring' lines: none, one, or one per item.
export function bringLines(card: Card): string[] {
  return card.bring === undefined ? [] : [card.bring].flat();
}

export function mapUrl(address: string): string {
  return `https://maps.google.com/?q=${encodeURIComponent(address)}`;
}
