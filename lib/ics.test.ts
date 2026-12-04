import { describe, expect, it } from 'vitest';
import { cards, lastUpdated } from '../content/itinerary';
import { applyEdits } from './itinerary';
import { buildCalendar, googleCalendarUrl, pickCards } from './ics';

const ics = buildCalendar(cards, lastUpdated);
// Every content card has a time now, so the TBD tests clear one.
const withTbd = cards.map((c) => (c.tag === 'Pub' ? { ...c, start: undefined, end: undefined } : c));
const unfolded = ics.replace(/\r\n /g, '');

describe('buildCalendar', () => {
  it('uses CRLF and wraps events in a calendar', () => {
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics.replace(/\r\n/g, '')).not.toContain('\n');
  });

  it('includes every card with a start and leaves TBD cards out', () => {
    const out = buildCalendar(withTbd, lastUpdated).replace(/\r\n /g, '');
    expect(out.match(/BEGIN:VEVENT/g)).toHaveLength(withTbd.filter((c) => c.start).length);
    expect(unfolded).toContain('SUMMARY:Pre-game at Steeplejack');
    expect(out).not.toContain('SUMMARY:Pre-game at Steeplejack');
  });

  it('writes times in UTC', () => {
    expect(unfolded).toContain('DTSTART:20261219T030000Z'); // Fri 7:00 PM Pacific.
  });

  it('escapes commas in text', () => {
    expect(unfolded).toContain('LOCATION:930 SW 6th Ave\\, Portland\\, OR');
  });

  it('escapes semicolons in text', () => {
    const edited = cards.map((c, i) => (i === 0 ? { ...c, place: 'Bar X; back room' } : c));
    expect(buildCalendar(edited, lastUpdated).replace(/\r\n /g, '')).toContain('Bar X\\; back room');
  });

  it('folds lines at 75 octets', () => {
    for (const line of ics.split('\r\n')) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
  });
});

describe('pickCards', () => {
  it('keeps every card without ?events', () => {
    expect(pickCards(cards, null)).toEqual(cards);
  });

  it('keeps only the picked tags, in content order', () => {
    expect(pickCards(cards, 'Airsoft,Dinner').map((c) => c.tag)).toEqual(['Dinner', 'Airsoft']);
  });

  it('ignores unknown tags', () => {
    expect(pickCards(cards, 'Nope')).toEqual([]);
  });
});

describe('googleCalendarUrl', () => {
  const dinner = cards.find((c) => c.tag === 'Dinner')!;
  const url = new URL(googleCalendarUrl(dinner)!);

  it('fills in the event in UTC, shown in Pacific', () => {
    expect(url.origin + url.pathname).toBe('https://calendar.google.com/calendar/render');
    expect(url.searchParams.get('action')).toBe('TEMPLATE');
    expect(url.searchParams.get('text')).toBe('Dinner at Fogo de Chao');
    expect(url.searchParams.get('dates')).toBe('20261219T030000Z/20261219T050000Z');
    expect(url.searchParams.get('ctz')).toBe('America/Los_Angeles');
    expect(url.searchParams.get('location')).toBe('930 SW 6th Ave, Portland, OR');
  });

  it('gives a card with no end one hour', () => {
    const noEnd = new URL(googleCalendarUrl({ ...dinner, end: undefined })!);
    expect(noEnd.searchParams.get('dates')).toBe('20261219T030000Z/20261219T040000Z');
  });

  it('is null for a TBD card', () => {
    expect(googleCalendarUrl(withTbd.find((c) => c.tag === 'Pub')!)).toBeNull();
  });
});

describe('calendar UIDs', () => {
  it('keeps the content UID when the organizer moves an event', () => {
    const edited = applyEdits(cards, {
      updatedAt: null,
      cards: { Dinner: { start: '2026-12-18T19:45', end: null, place: null, address: null } },
    });
    const out = buildCalendar(edited, lastUpdated).replace(/\r\n /g, '');
    expect(out).toContain('UID:2026-12-18T19:00-dinner@zach-attack');
    expect(out).toContain('DTSTART:20261219T034500Z');
  });

});
