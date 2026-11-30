import { describe, expect, it } from 'vitest';
import { feed, raceRows, winners } from './race';
import type { HistoryLine, Standing } from './scores';

const line = (id: string, points: number, at: string, challengeId: string | null = null): HistoryLine => ({
  id,
  points,
  label: id,
  time: '',
  at,
  challengeId,
});
const team = (id: string, total: number, history: HistoryLine[] = []): Standing => ({
  id,
  name: `${id} Squad`,
  color: '#fff',
  total,
  members: [],
  history,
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
      ['g3', 'gray Squad'],
      ['r2', 'red Squad'],
      ['g1', 'gray Squad'],
      ['r1', 'red Squad'],
    ]);
  });
});

describe('winners', () => {
  const at = '2026-12-19T05:00:00Z';
  const list = [
    team('red', 0, [line('a', 2, at, 'photo'), line('b', 2, at, 'darts')]),
    team('gray', 0, [line('c', 3, at, 'darts'), line('d', 2, at, 'photo')]),
    team('blue', 0),
  ];

  it('lists every squad that got an award challenge', () => {
    expect(winners(list, 'photo', 'award').map((w) => w.name)).toEqual(['red Squad', 'gray Squad']);
  });

  it('lists 1st place only for a placement', () => {
    expect(winners(list, 'darts', 'placement').map((w) => w.name)).toEqual(['gray Squad']);
  });

  it('is empty while a challenge is open', () => {
    expect(winners(list, 'toast', 'award')).toEqual([]);
    expect(winners(list, 'trivia', 'placement')).toEqual([]);
  });
});
