import type { Card } from '../content/itinerary';
import { formatClock, pacificToUtc } from './time';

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

export function mapUrl(address: string): string {
  return `https://maps.google.com/?q=${encodeURIComponent(address)}`;
}
