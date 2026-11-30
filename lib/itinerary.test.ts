import { describe, expect, it } from 'vitest';
import type { Card } from '../content/itinerary';
import { cardStatuses, currentCardIndex, mapUrl, parsePlanView, showsLive, timeRange, weekendWindow } from './itinerary';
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
