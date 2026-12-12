import { describe, expect, it } from 'vitest';
import { challengeStatus, feed, raceRows, winners } from './race';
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
  name: `${id} Team`,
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
      ['g3', 'gray Team'],
      ['r2', 'red Team'],
      ['g1', 'gray Team'],
      ['r1', 'red Team'],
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

  it('lists every team that got an award challenge', () => {
    expect(winners(list, 'photo', 'award').map((w) => w.name)).toEqual(['red Team', 'gray Team']);
  });

  it('lists 1st place only for a placement', () => {
    expect(winners(list, 'darts', 'placement').map((w) => w.name)).toEqual(['gray Team']);
  });

  it('is empty while a challenge is open', () => {
    expect(winners(list, 'toast', 'award')).toEqual([]);
    expect(winners(list, 'trivia', 'placement')).toEqual([]);
  });
});

describe('challengeStatus', () => {
  const t = '2026-12-18T22:00:00Z';
  const award = { id: 'c', kind: 'award' as const, max: null };
  const list = [team('red', 2, [line('a', 2, t, 'c')]), team('gray', 0)];

  it('is open until someone has it, and closed after the final', () => {
    expect(challengeStatus([team('red', 0), team('gray', 0)], award, 'red', false)).toEqual({ kind: 'open' });
    expect(challengeStatus([team('red', 0), team('gray', 0)], award, 'red', true)).toEqual({ kind: 'closed' });
  });

  it("says You when the guest's team has it, else names the teams that do", () => {
    expect(challengeStatus(list, award, 'red', false)).toEqual({ kind: 'mine', text: 'You' });
    expect(challengeStatus(list, award, 'gray', false)).toEqual({ kind: 'teams', prefix: null, teams: [{ name: 'red Team', color: '#fff' }] });
    expect(challengeStatus(list, { ...award, kind: 'first' }, null, false)).toMatchObject({ kind: 'teams', prefix: null });
  });

  it('names 1st place for a placement, even for the 1st team', () => {
    const placed = [team('red', 2, [line('a', 2, t, 'c')]), team('gray', 3, [line('b', 3, t, 'c')])];
    expect(challengeStatus(placed, { ...award, kind: 'placement' }, 'gray', false)).toEqual({
      kind: 'teams',
      prefix: '1st',
      teams: [{ name: 'gray Team', color: '#fff' }],
    });
  });

  it("counts a per-member challenge for the guest's team, 0 included", () => {
    const drink = { id: 'c', kind: 'per_member' as const, max: 3 };
    const counted = [team('red', 3, [line('a', 2, t, 'c'), line('b', 1, t, 'c')]), team('gray', 0)];
    expect(challengeStatus(counted, drink, 'red', false)).toEqual({ kind: 'mine', text: '3/3' });
    expect(challengeStatus(counted, drink, 'gray', false)).toEqual({ kind: 'mine', text: '0/3' });
    // A guest with no team sees who has some.
    expect(challengeStatus(counted, drink, null, false)).toMatchObject({ kind: 'teams', prefix: null });
  });
});
