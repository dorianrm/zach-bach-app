import { describe, expect, it } from 'vitest';
import { feed, maxPoints, pointsFor, raceRows, scorers, ticker } from './race';
import type { HistoryLine, Standing } from './scores';

const line = (id: string, points: number, at: string, challengeId: string | null = null, source: HistoryLine['source'] = 'bonus'): HistoryLine => ({
  id,
  points,
  label: id,
  time: '',
  at,
  challengeId,
  source,
});
const team = (id: string, total: number, history: HistoryLine[] = []): Standing => ({
  id,
  name: `${id} Team`,
  color: '#fff',
  total,
  members: [],
  history,
});

describe('ticker', () => {
  it('says nothing yet, then bingo head starts, then the newest award', () => {
    expect(ticker([team('red', 0), team('gray', 0)])).toEqual({ kind: 'none' });
    const bingo = [team('red', 3, [line('b1', 3, '2026-12-19T01:00:00Z', null, 'bingo')]), team('gray', 3, [line('bo', 3, '2026-12-19T02:00:00Z', null, 'blackout')])];
    expect(ticker(bingo)).toEqual({ kind: 'bingo' });
    bingo[1].history.push(line('jig', 2, '2026-12-19T05:00:00Z'));
    expect(ticker(bingo)).toMatchObject({ kind: 'latest', line: { id: 'jig', team: 'gray Team' } });
  });
});

describe('raceRows', () => {
  it('ranks, counts points behind and sizes bars against the leader', () => {
    const rows = raceRows([team('red', 12), team('blue', 9), team('gray', 6)]);
    expect(rows.map((r) => [r.id, r.place, r.behind, r.bar, r.crown, r.tiedFirst])).toEqual([
      ['red', 1, 0, 100, true, false],
      ['blue', 2, 3, 75, false, false],
      ['gray', 3, 6, 50, false, false],
    ]);
  });

  it('shares 1st and the crown on a tie at the top', () => {
    const rows = raceRows([team('red', 4), team('blue', 4), team('gray', 1)]);
    expect(rows.map((r) => [r.place, r.crown, r.tiedFirst])).toEqual([
      [1, true, true],
      [1, true, true],
      [3, false, false],
    ]);
  });

  it('gives no crown and empty bars before anyone scores', () => {
    const rows = raceRows([team('red', 0), team('blue', 0)]);
    expect(rows.map((r) => [r.place, r.bar, r.crown])).toEqual([
      [1, 0, false],
      [1, 0, false],
    ]);
  });

  it('keeps a bar for a negative total at 0', () => {
    expect(raceRows([team('red', 2), team('blue', -1)])[1].bar).toBe(0);
  });
});

describe('feed', () => {
  it('merges every team newest first, 1st before 2nd within one placement', () => {
    const lines = feed([
      team('red', 0, [line('r2', 2, '2026-12-19T05:30:00Z'), line('r1', 1, '2026-12-19T05:10:00Z')]),
      team('gray', 0, [line('g3', 3, '2026-12-19T05:30:00Z'), line('g1', 1, '2026-12-19T05:20:00Z')]),
    ]);
    expect(lines.map((l) => [l.id, l.team])).toEqual([
      ['g3', 'gray Team'],
      ['r2', 'red Team'],
      ['g1', 'gray Team'],
      ['r1', 'red Team'],
    ]);
  });
});

describe('pointsFor and scorers', () => {
  const list = [
    team('red', 5, [line('r1', 2, '2026-12-19T05:00:00Z', 'darts'), line('r2', 1, '2026-12-19T05:01:00Z', 'drink'), line('r3', 2, '2026-12-19T05:02:00Z', 'drink')]),
    team('gray', 3, [line('g1', 3, '2026-12-19T05:00:00Z', 'darts')]),
    team('blue', 0),
  ];

  it('adds up a team, rows of a per-member challenge included', () => {
    expect(pointsFor(list[0], 'drink')).toBe(3);
    expect(pointsFor(list[2], 'drink')).toBe(0);
    expect(pointsFor(undefined, 'drink')).toBe(0);
  });

  it('lists the teams that scored, most points first, and no one else', () => {
    expect(scorers(list, 'darts').map((s) => [s.id, s.points])).toEqual([
      ['gray', 3],
      ['red', 2],
    ]);
    expect(scorers(list, 'toast')).toEqual([]);
  });
});

describe('maxPoints', () => {
  it('counts 1st place for a placement and the cap for a per-member challenge', () => {
    expect(
      maxPoints([
        { kind: 'placement', points: 3, max: null },
        { kind: 'award', points: 2, max: null },
        { kind: 'per_member', points: 1, max: 3 },
        { kind: 'first', points: 2, max: null },
      ]),
    ).toBe(10);
    expect(maxPoints([])).toBe(0);
  });
});
