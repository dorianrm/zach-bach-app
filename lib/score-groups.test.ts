import { describe, expect, it } from 'vitest';
import { scoreGroups, type AwardRow } from './score-groups';

const names = { red: 'Red Team', blue: 'Blue Team', gray: 'Gray Team' };
const row = (id: string, over: Partial<AwardRow>): AwardRow => ({
  id,
  team_id: 'red',
  points: 2,
  source: 'challenge',
  note: null,
  challenge_id: 'a-photo',
  created_at: `2026-12-18T20:00:0${id.slice(-1)}Z`,
  ...over,
});

describe('scoreGroups', () => {
  it('lists challenge awards under their challenge, oldest first', () => {
    const g = scoreGroups(
      [row('r2', { team_id: 'blue' }), row('r1', {})],
      names,
      new Set(['a-photo']),
    );
    expect(g.byChallenge['a-photo']).toEqual([
      { id: 'r1', lines: ['Red Team +2'] },
      { id: 'r2', lines: ['Blue Team +2'] },
    ]);
  });

  it('keeps a placement as one entry, in finishing order', () => {
    const at = '2026-12-18T20:00:00Z';
    const g = scoreGroups(
      [
        row('p2', { team_id: 'red', points: 2, source: 'placement', challenge_id: 'a-darts', created_at: at }),
        row('p1', { team_id: 'gray', points: 3, source: 'placement', challenge_id: 'a-darts', created_at: at }),
      ],
      names,
      new Set(['a-darts']),
    );
    expect(g.byChallenge['a-darts']).toEqual([{ id: 'p1', lines: ['1st Gray Team +3', '2nd Red Team +2'] }]);
  });

  it('puts bonus rows apart, sums bingo per team, and keeps points of deleted challenges', () => {
    const g = scoreGroups(
      [
        row('b1', { source: 'bonus', points: -2, note: 'Late', challenge_id: null }),
        row('g1', { source: 'bingo', team_id: 'gray', points: 3, challenge_id: null }),
        row('g2', { source: 'blackout', team_id: 'gray', points: 5, challenge_id: null }),
        row('o1', { note: 'Pinball', challenge_id: 'gone' }),
      ],
      names,
      new Set(['a-photo']),
    );
    expect(g.bonus).toEqual([{ id: 'b1', lines: ['-2 Red Team: Late'] }]);
    expect(g.bingo).toEqual({ gray: 8 });
    expect(g.orphaned).toEqual([{ id: 'o1', lines: ['+2 Red Team: Pinball'] }]);
    expect(g.byChallenge).toEqual({});
  });
});
