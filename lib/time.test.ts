import { describe, expect, it } from 'vitest';
import { ago, countdown, countdownParts, formatClock, formatStamp, pacificToUtc, startsIn, utcToPacific } from './time';

describe('pacificToUtc', () => {
  it('converts PST (UTC-8) wall clock to UTC', () => {
    expect(new Date(pacificToUtc('2026-12-18T19:00')).toISOString()).toBe('2026-12-19T03:00:00.000Z');
  });

  it('converts PDT (UTC-7) wall clock to UTC', () => {
    expect(new Date(pacificToUtc('2026-07-04T12:00')).toISOString()).toBe('2026-07-04T19:00:00.000Z');
  });

  it('rejects a malformed time', () => {
    expect(() => pacificToUtc('2026-12-18 19:00')).toThrow();
  });
});

describe('utcToPacific', () => {
  it('turns an instant into a Pacific wall clock', () => {
    expect(utcToPacific(Date.parse('2026-12-19T03:00:00Z'))).toBe('2026-12-18T19:00');
    expect(utcToPacific(Date.parse('2026-12-19T08:05:00Z'))).toBe('2026-12-19T00:05');
  });

  it('round-trips with pacificToUtc', () => {
    expect(utcToPacific(pacificToUtc('2026-12-19T22:30'))).toBe('2026-12-19T22:30');
  });
});

describe('formatting', () => {
  it('formats a clock in Pacific time', () => {
    expect(formatClock('2026-12-18T19:00')).toEqual({ clock: '7:00', period: 'PM' });
    expect(formatClock('2026-12-19T01:00')).toEqual({ clock: '1:00', period: 'AM' });
  });

  it('formats the updated stamp', () => {
    expect(formatStamp('2026-11-25T21:00')).toBe('Nov 25, 9:00 PM');
  });
});

describe('countdown', () => {
  const start = pacificToUtc('2026-12-18T19:00');
  const before = (minutes: number) => start - minutes * 60_000;

  it('counts whole days while a day or more is left', () => {
    expect(countdown(before(20 * 24 * 60 + 7 * 60), start)).toBe('20 days to go');
    expect(countdown(before(24 * 60), start)).toBe('1 day to go');
  });

  it('counts hours and minutes on the last day', () => {
    expect(countdown(before(5 * 60 + 12), start)).toBe('Starts in 5h 12m');
    expect(countdown(before(60), start)).toBe('Starts in 1h 0m');
  });

  it('counts minutes in the last hour, never 0 min', () => {
    expect(countdown(before(8), start)).toBe('Starts in 8 min');
    expect(countdown(start - 20_000, start)).toBe('Starts in 1 min');
  });

  it('is null once the weekend has started', () => {
    expect(countdown(start, start)).toBeNull();
    expect(countdown(start + 60_000, start)).toBeNull();
  });
});

describe('countdownParts', () => {
  const start = pacificToUtc('2026-12-18T19:00');
  const before = (minutes: number) => start - minutes * 60_000;

  it('splits the time left into days, hours and minutes', () => {
    expect(countdownParts(before(19 * 24 * 60 + 6 * 60 + 12), start)).toEqual({ days: 19, hours: 6, minutes: 12 });
    expect(countdownParts(before(59), start)).toEqual({ days: 0, hours: 0, minutes: 59 });
  });

  it('is null once the weekend has started', () => {
    expect(countdownParts(start, start)).toBeNull();
  });
});

describe('startsIn', () => {
  const start = pacificToUtc('2026-12-19T20:30');
  it('counts hours and padded minutes, then minutes', () => {
    expect(startsIn(start - (2 * 60 + 5) * 60_000, start)).toBe('in 2h 05m');
    expect(startsIn(start - 12 * 60_000, start)).toBe('in 12 min');
    expect(startsIn(start - 10_000, start)).toBe('in 1 min');
  });
  it('says now once it has started', () => {
    expect(startsIn(start, start)).toBe('now');
  });
});

describe('ago', () => {
  const at = '2026-12-19T05:14:00Z';
  const t = Date.parse(at);
  it('says now under a minute, then minutes', () => {
    expect(ago(t + 30_000, at)).toBe('now');
    expect(ago(t - 30_000, at)).toBe('now');
    expect(ago(t + 2 * 60_000, at)).toBe('2m');
    expect(ago(t + 59 * 60_000, at)).toBe('59m');
  });
  it('shows the Pacific clock from an hour on', () => {
    expect(ago(t + 60 * 60_000, at)).toBe('9:14 PM');
  });
});
