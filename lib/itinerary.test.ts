import { describe, expect, it } from 'vitest';
import { cards as contentCards, type Card } from '../content/itinerary';
import {
  applyEdits,
  cardStatuses,
  currentCardIndex,
  itineraryUpdated,
  mapUrl,
  NO_EDITS,
  parseEdits,
  parsePlanView,
  sameAsContent,
  showsLive,
  timeRange,
  validateEdit,
  weekendWindow,
  withEdit,
} from './itinerary';
import { pacificToUtc } from './time';

const cards: Card[] = [
  { day: 'fri', title: 'Dinner', start: '2026-12-18T19:00', end: '2026-12-18T21:30', tag: 'Dinner' },
  { day: 'fri', title: 'Crawl', start: '2026-12-18T21:30', tag: 'Crawl' }, // No end.
  { day: 'sat', title: 'Topgolf', tag: 'Topgolf' }, // TBD.
  { day: 'sat', title: 'Airsoft', start: '2026-12-19T20:30', end: '2026-12-19T22:30', tag: 'Airsoft' },
];
const at = (local: string) => pacificToUtc(local);

describe('currentCardIndex', () => {
  it('finds nothing before the first card', () => {
    expect(currentCardIndex(cards, at('2026-12-18T18:59'))).toBe(-1);
  });

  it('includes the start and excludes the end', () => {
    expect(currentCardIndex(cards, at('2026-12-18T19:00'))).toBe(0);
    expect(currentCardIndex(cards, at('2026-12-18T21:29'))).toBe(0);
    expect(currentCardIndex(cards, at('2026-12-18T21:30'))).toBe(1);
  });

  it('keeps a card with no end as now until the next card starts', () => {
    expect(currentCardIndex(cards, at('2026-12-19T15:00'))).toBe(1);
    expect(currentCardIndex(cards, at('2026-12-19T20:30'))).toBe(3);
  });

  it('never marks a TBD card', () => {
    for (const t of ['2026-12-19T12:00', '2026-12-19T16:00']) {
      expect(currentCardIndex(cards, at(t))).not.toBe(2);
    }
  });

  it('finds nothing after the last end', () => {
    expect(currentCardIndex(cards, at('2026-12-19T22:30'))).toBe(-1);
  });

  it('works whatever the order of the cards', () => {
    expect(currentCardIndex([cards[3], cards[0]], at('2026-12-18T20:00'))).toBe(1);
  });
});

describe('mapUrl', () => {
  it('encodes the address', () => {
    expect(mapUrl('930 SW 6th Ave, Portland, OR')).toBe('https://maps.google.com/?q=930%20SW%206th%20Ave%2C%20Portland%2C%20OR');
  });
});

describe('cardStatuses', () => {
  // Like the real plan: the crawl ends, then a TBD Saturday card before airsoft.
  const plan: Card[] = [
    { day: 'fri', title: 'Dinner', start: '2026-12-18T19:00', end: '2026-12-18T21:30', tag: 'Dinner' },
    { day: 'fri', title: 'Crawl', start: '2026-12-18T21:30', end: '2026-12-19T01:00', tag: 'Crawl' },
    { day: 'sat', title: 'Topgolf', tag: 'Topgolf' }, // TBD.
    { day: 'sat', title: 'Airsoft', start: '2026-12-19T20:30', end: '2026-12-19T22:30', tag: 'Airsoft' },
  ];

  it('marks everything upcoming before the weekend', () => {
    expect(cardStatuses(plan, at('2026-12-18T18:00'))).toEqual(['upcoming', 'upcoming', 'upcoming', 'upcoming']);
  });

  it('marks the card happening now and the ones before it as done', () => {
    expect(cardStatuses(plan, at('2026-12-18T22:00'))).toEqual(['done', 'now', 'upcoming', 'upcoming']);
  });

  it('keeps a TBD card upcoming until a later card moves', () => {
    expect(cardStatuses(plan, at('2026-12-19T15:00'))).toEqual(['done', 'done', 'upcoming', 'upcoming']);
    expect(cardStatuses(plan, at('2026-12-19T21:00'))).toEqual(['done', 'done', 'done', 'now']);
  });

  it('treats a card with no end as done once the next timed card starts', () => {
    expect(cardStatuses(cards, at('2026-12-19T21:00'))).toEqual(['done', 'done', 'done', 'now']);
  });
});

describe('weekendWindow', () => {
  it('runs from the first start to the last end', () => {
    expect(weekendWindow(cards)).toEqual({ startMs: at('2026-12-18T19:00'), endMs: at('2026-12-19T22:30') });
  });
});

describe('timeRange', () => {
  it('shows the end only when there is one, and its period only when it changes', () => {
    expect(timeRange(cards[0])).toBe('7:00 PM to 9:30');
    expect(timeRange({ ...cards[1], end: '2026-12-19T01:00', endApprox: true })).toBe('9:30 PM to ~1:00 AM');
    expect(timeRange(cards[1])).toBe('9:30 PM');
  });
  it('falls back to the time hint, then TBD', () => {
    expect(timeRange({ ...cards[2], timeHint: 'afternoon' })).toBe('afternoon');
    expect(timeRange(cards[2])).toBe('TBD');
  });
});

describe('Plan view switch', () => {
  const window = weekendWindow(cards);
  const before = at('2026-12-01T12:00');
  const during = at('2026-12-18T22:00');

  it('follows the clock on auto', () => {
    expect(showsLive('auto', before, window)).toBe(false);
    expect(showsLive('auto', during, window)).toBe(true);
    expect(showsLive('auto', window.endMs, window)).toBe(false);
    expect(showsLive('auto', null, window)).toBe(false);
  });

  it('forces the live view or the itinerary', () => {
    expect(showsLive('live', before, window)).toBe(true);
    expect(showsLive('live', null, window)).toBe(true);
    expect(showsLive('before', during, window)).toBe(false);
  });

  it('reads anything unknown as auto', () => {
    expect(parsePlanView('live')).toBe('live');
    expect(parsePlanView(undefined)).toBe('auto');
    expect(parsePlanView('nope')).toBe('auto');
  });
});

describe('itinerary edits', () => {
  const dinner = cards[0];
  const topgolf = cards[2];
  const edit = (input: Partial<Record<'start' | 'end' | 'place' | 'address', string>>, card = dinner) =>
    validateEdit(card, { start: '', end: '', place: '', address: '', ...input }, cards);

  it('needs a different tag on every content card, since edits are keyed by tag', () => {
    const tags = contentCards.map((c) => c.tag);
    expect(new Set(tags).size).toBe(tags.length);
  });

  it('accepts a start on the card day and an end after it', () => {
    expect(edit({ start: '2026-12-18T19:30', end: '2026-12-18T22:00', place: '  Fogo  de Chao ' })).toEqual({
      edit: { start: '2026-12-18T19:30', end: '2026-12-18T22:00', place: 'Fogo de Chao', address: null },
    });
  });

  it('lets an end run past midnight', () => {
    expect(edit({ start: '2026-12-18T21:30', end: '2026-12-19T01:30' })).toHaveProperty('edit');
  });

  it('refuses a start on another day, an end before the start, and an end with no start', () => {
    expect(edit({ start: '2026-12-19T19:00' })).toEqual({ error: 'The start must be on Friday, Dec 18.' });
    expect(edit({ start: '2026-12-18T19:00', end: '2026-12-18T19:00' })).toEqual({
      error: 'The end must come after the start.',
    });
    expect(edit({ end: '2026-12-18T21:00' })).toEqual({ error: 'Add a start time, or clear the end.' });
    expect(edit({ start: '2026-12-18 19:00' })).toEqual({ error: 'The start time is not a valid time.' });
    expect(edit({ start: '2026-12-18T25:00' })).toEqual({ error: 'The start time is not a valid time.' });
  });

  it('keeps the start between the timed cards around it, so Plan stays in time order', () => {
    expect(edit({ start: '2026-12-18T22:00' })).toEqual({
      error: 'This would start after Crawl (9:30 PM). Move that one first.',
    });
    const crawl = cards[1];
    expect(edit({ start: '2026-12-18T18:30' }, crawl)).toEqual({
      error: 'This would start before Dinner (7:00 PM). Move that one first.',
    });
    // Equal starts keep content order. A TBD card in between does not count.
    expect(edit({ start: '2026-12-18T21:30' })).toHaveProperty('edit');
    expect(edit({ start: '2026-12-19T21:00' }, topgolf)).toEqual({
      error: 'This would start after Airsoft (8:30 PM). Move that one first.',
    });
    expect(edit({ start: '2026-12-19T15:00' }, topgolf)).toHaveProperty('edit');
  });

  it('checks the order against the edited itinerary, so moving the later card first works', () => {
    const later = applyEdits(cards, {
      updatedAt: null,
      cards: { Crawl: { start: '2026-12-18T23:00', end: null, place: null, address: null } },
    });
    expect(validateEdit(dinner, { start: '2026-12-18T22:00', end: '', place: '', address: '' }, later)).toHaveProperty(
      'edit',
    );
  });

  it('refuses a place or address that is too long', () => {
    expect(edit({ place: 'x'.repeat(121) })).toHaveProperty('error');
  });

  it('gives a TBD card a time, and a blank start makes a card TBD again', () => {
    const r = edit({ start: '2026-12-19T15:00' }, topgolf);
    if (!('edit' in r)) throw new Error(r.error);
    const timed = applyEdits(cards, withEdit(NO_EDITS, 'Topgolf', r.edit, 0));
    expect(timed[2].start).toBe('2026-12-19T15:00');

    const cleared = applyEdits(cards, {
      updatedAt: null,
      cards: { Dinner: { start: null, end: null, place: null, address: null } },
    });
    expect(cleared[0].start).toBeUndefined();
    expect(timeRange(cleared[0])).toBe('TBD');
  });

  it('replaces only the edited card and keeps its other fields', () => {
    const edited = applyEdits(contentCards, {
      updatedAt: null,
      cards: { Airsoft: { start: '2026-12-19T21:00', end: null, place: 'Arena', address: '1 Main St' } },
    });
    const airsoft = edited.find((c) => c.tag === 'Airsoft')!;
    expect(airsoft).toMatchObject({ start: '2026-12-19T21:00', place: 'Arena', address: '1 Main St', arriveEarly: 'Arrive 15-30 min early.' });
    expect(airsoft.end).toBeUndefined();
    expect(edited.filter((c) => c.tag !== 'Airsoft')).toEqual(contentCards.filter((c) => c.tag !== 'Airsoft'));
  });

  it('moves the live window with the edits', () => {
    const edited = applyEdits(cards, {
      updatedAt: null,
      cards: { Airsoft: { start: '2026-12-19T21:00', end: '2026-12-19T23:30', place: null, address: null } },
    });
    expect(weekendWindow(edited).endMs).toBe(at('2026-12-19T23:30'));
  });

  it('resets one card and stamps every change', () => {
    const one = { start: '2026-12-18T20:00', end: null, place: null, address: null };
    const saved = withEdit(NO_EDITS, 'Dinner', one, at('2026-12-18T18:05'));
    expect(saved).toEqual({ updatedAt: '2026-12-18T18:05', cards: { Dinner: one } });
    expect(withEdit(saved, 'Dinner', null, at('2026-12-18T18:10'))).toEqual({ updatedAt: '2026-12-18T18:10', cards: {} });
  });

  it('spots an edit that matches the content, so saving it unchanged is a reset', () => {
    const same = { start: '2026-12-18T19:00', end: '2026-12-18T21:30', place: null, address: null };
    expect(sameAsContent(dinner, same)).toBe(true);
    expect(sameAsContent(dinner, { ...same, place: 'Fogo' })).toBe(false);
    expect(sameAsContent(topgolf, { start: null, end: null, place: null, address: null })).toBe(true);
  });

  it('reads a bad stored value as no edits, and drops bad entries', () => {
    expect(parseEdits(undefined)).toEqual(NO_EDITS);
    expect(parseEdits('nope')).toEqual(NO_EDITS);
    const good = { start: '2026-12-18T20:00', end: null, place: null, address: null };
    expect(
      parseEdits({ updatedAt: '2026-12-18T18:05', cards: { Dinner: good, Crawl: { start: 'soon' }, Pub: null } }),
    ).toEqual({ updatedAt: '2026-12-18T18:05', cards: { Dinner: good } });
  });

  it('shows the later of the content stamp and the last edit', () => {
    expect(itineraryUpdated('2026-11-25T21:00', NO_EDITS)).toBe('2026-11-25T21:00');
    expect(itineraryUpdated('2026-11-25T21:00', { updatedAt: '2026-12-18T18:05', cards: {} })).toBe('2026-12-18T18:05');
    expect(itineraryUpdated('2026-12-20T09:00', { updatedAt: '2026-12-18T18:05', cards: {} })).toBe('2026-12-20T09:00');
  });
});
