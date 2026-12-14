import { describe, expect, it } from 'vitest';
import { recap, shortStop, type RecapChallenge, type RecapStop } from './recap';
import type { HistoryLine, Standing } from './scores';

// Stop 1 opens at 21:00, Stop 2 at 22:00, Stop 3 at 23:00 (UTC, for the test only).
const T = (h: number, m = 0) => `2026-12-19T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`;

const ch = (id: string, kind: RecapChallenge['kind'], category: RecapChallenge['category'] = 'bar_game', max: number | null = null): RecapChallenge => ({
  id,
  title: id,
  kind,
  category,
  max,
});
const stops: RecapStop[] = [
  { id: 'kells', name: 'Kells Irish Pub', revealedAt: T(21), challenges: [ch('darts', 'placement'), ch('jig', 'award'), ch('pint', 'per_member', 'drink', 3)] },
  { id: 'kontrol', name: 'Ground Kontrol', revealedAt: T(22), challenges: [ch('pacman', 'placement'), ch('photo', 'first', 'walk')] },
  { id: 'hall', name: 'Hallway PDX', revealedAt: T(23), challenges: [ch('song', 'placement')] },
];
const anytime = [ch('stranger', 'first', 'all_night'), ch('chant', 'award', 'all_night')];

let n = 0;
const line = (points: number, at: string, challengeId: string | null, source: HistoryLine['source'] = 'challenge', label = 'Bonus'): HistoryLine => ({
  id: `l${n++}`,
  points,
  label,
  time: '',
  at,
  challengeId,
  source,
});
// History newest first, like standings() returns it.
const team = (id: string, history: HistoryLine[]): Standing => ({
  id,
  name: `${id} Team`,
  color: `#${id}`,
  total: history.reduce((s, h) => s + h.points, 0),
  members: [`${id}1`, `${id}2`],
  history: [...history].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)),
});
const sorted = (list: Standing[]) => [...list].sort((a, b) => b.total - a.total);

// Red leads early, Blue wins by taking Stop 2 and Stop 3.
const red = team('red', [
  line(3, T(20), null, 'bingo', 'Bingo 1st'),
  line(3, T(21, 10), 'darts', 'placement'),
  line(2, T(21, 20), 'jig'),
  line(1, T(22, 10), 'pacman', 'placement'),
  line(1, T(23, 10), 'song', 'placement'),
]);
const blue = team('blue', [
  line(2, T(21, 10), 'darts', 'placement'),
  line(1, T(21, 30), 'pint'),
  line(1, T(21, 31), 'pint'),
  line(3, T(22, 10), 'pacman', 'placement'),
  line(2, T(22, 20), 'photo'),
  line(3, T(22, 40), 'stranger'),
  line(3, T(23, 10), 'song', 'placement'),
  line(-1, T(23, 20), null, 'bonus', 'Spilled a drink'),
]);
const gray = team('gray', [
  line(1, T(21, 10), 'darts', 'placement'),
  line(2, T(22, 10), 'pacman', 'placement'),
  line(2, T(23, 10), 'song', 'placement'),
  line(1, T(23, 30), 'pint'), // Given late, from Scores: still a Kells point.
]);
const list = sorted([red, blue, gray]);

describe('recap', () => {
  const r = recap(list, stops, anytime);

  it('names one winner and the margin to 2nd', () => {
    expect(r.winners.map((w) => w.id)).toEqual(['blue']);
    expect(r.margin).toBe(14 - 10);
  });

  it('runs the race from the start through each stop, with stop points at their stop', () => {
    expect(r.race?.labels).toEqual(['Start', 'Kells', 'Ground', 'Hallway']);
    const by = Object.fromEntries(r.race!.series.map((s) => [s.id, s.points]));
    // The stranger bounty (no stop) counts at Stop 2, given after it opened. Gray's late pint counts at Kells.
    expect(by).toEqual({ blue: [0, 4, 12, 14], red: [3, 8, 9, 10], gray: [0, 2, 4, 6] });
    // Red led from the start to Stop 1, Blue took over at Stop 2 and kept it.
    expect(r.race?.leadChanges).toBe(1);
    expect(r.race?.leadFrom).toBe(2);
  });

  it('counts the night in numbers', () => {
    expect(r.numbers).toEqual({ points: 14 + 10 + 6, challenges: 7, drinkRounds: 3, games: 3 });
  });

  it('gives awards, with every team on the same most sharing one', () => {
    const by = Object.fromEntries(r.awards.map((a) => [a.id, [a.detail, a.teams.map((t) => t.id)]]));
    expect(by.kings).toEqual(['2 wins of 3 games', ['blue']]);
    expect(by['best-stop']).toEqual(['+8 at Ground Kontrol', ['blue']]);
    expect(by.thirstiest).toEqual(['2 drink rounds', ['blue']]);
    expect(by.bounties).toEqual(['2 of 2 bounties', ['blue']]);
    // Blue was 2nd after Kells and won: up one place. Nobody climbed more.
    expect(by.comeback).toEqual(['2nd after Kells Irish Pub, 1st at the end', ['blue']]);
  });

  it('splits each team by kind and groups its points by stop, in route order', () => {
    const b = r.teams.find((t) => t.id === 'blue')!;
    expect(b.place).toBe(1);
    expect(b.kinds).toEqual([
      { kind: 'placement', points: 8 },
      { kind: 'open', points: 2 },
      { kind: 'bounty', points: 5 },
      { kind: 'bonus', points: -1 },
    ]);
    expect(b.groups.map((g) => [g.title, g.points])).toEqual([
      ['1. Kells Irish Pub', 4],
      ['2. Ground Kontrol', 5],
      ['3. Hallway PDX', 3],
      ['All night', 3],
      ['Bonus points', -1],
    ]);
    expect(b.groups[0].lines).toEqual([
      { id: 'darts', title: 'darts', tag: '2nd', count: null, points: 2 },
      { id: 'pint', title: 'pint', tag: null, count: '2 of 3', points: 2 },
    ]);
    expect(b.groups[1].lines.map((l) => l.tag)).toEqual(['1st', 'Bounty']);
    expect(b.groups[4].lines).toMatchObject([{ title: 'Spilled a drink', points: -1 }]);
    const red = r.teams.find((t) => t.id === 'red')!;
    expect(red.groups[0]).toMatchObject({ title: 'Bingo head start', points: 3, lines: [{ title: 'Bingo 1st' }] });
  });
});

describe('recap edge cases', () => {
  it('shares the win on a tie and gives no margin or lead', () => {
    const a = team('a', [line(3, T(21, 10), 'darts', 'placement')]);
    const b = team('b', [line(3, T(21, 20), 'jig')]);
    const r = recap([a, b], stops.slice(0, 1), []);
    expect(r.winners.map((w) => w.id)).toEqual(['a', 'b']);
    expect(r.margin).toBeNull();
    expect(r.race?.leadFrom).toBeNull();
  });

  it('has no race and no awards before any stop or point', () => {
    const r = recap([team('a', []), team('b', [])], [], anytime);
    expect(r.race).toBeNull();
    expect(r.awards).toEqual([]);
    expect(r.numbers).toEqual({ points: 0, challenges: 0, drinkRounds: 0, games: 0 });
    expect(r.teams.every((t) => t.groups.length === 0 && t.kinds.length === 0)).toBe(true);
  });

  it('counts bingo at the start of the race, even when given after a stop opened', () => {
    const a = team('a', [line(3, T(21, 30), null, 'blackout', 'Blackout'), line(1, T(21, 40), null, 'bonus')]);
    expect(recap([a], stops.slice(0, 1), []).race?.series[0].points).toEqual([3, 4]);
  });

  it('puts points of a deleted challenge under bonus points', () => {
    const a = team('a', [line(3, T(21, 10), 'gone', 'placement', '1st: Pinball')]);
    const t = recap([a], stops, []).teams[0];
    expect(t.kinds).toEqual([{ kind: 'bonus', points: 3 }]);
    expect(t.groups).toMatchObject([{ id: 'bonus', lines: [{ title: '1st: Pinball', points: 3 }] }]);
  });

  it('shortens a stop name to its first word', () => {
    expect(shortStop('Shanghai Tunnel Bar')).toBe('Shanghai');
  });
});
