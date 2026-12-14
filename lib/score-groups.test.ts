import { describe, expect, it } from 'vitest';
import { scoreFeed, type AwardRow } from './score-groups';

const names = { red: 'Red Team', blue: 'Blue Team', gray: 'Gray Team' };
const home = {
  'a-photo': { title: 'Photo with the bartender', group: 'stop-a' },
  'a-darts': { title: 'Darts', group: 'stop-a' },
  'any-chant': { title: 'Team chant', group: 'anytime' },
};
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

describe('scoreFeed', () => {
  it('lists awards newest first, each with its challenge and stop', () => {
    const f = scoreFeed([row('r1', {}), row('r2', { team_id: 'blue', challenge_id: 'any-chant', points: 1 })], names, home);
    expect(f.entries.map(({ id, teamId, title, label, group }) => ({ id, teamId, title, label, group }))).toEqual([
      { id: 'r2', teamId: 'blue', title: '+1 Blue Team', label: 'Team chant', group: 'anytime' },
      { id: 'r1', teamId: 'red', title: '+2 Red Team', label: 'Photo with the bartender', group: 'stop-a' },
    ]);
  });

  it('keeps a placement as one entry, in finishing order, about the winner', () => {
    const at = '2026-12-18T20:00:00Z';
    const f = scoreFeed(
      [
        row('p2', { team_id: 'red', points: 2, source: 'placement', challenge_id: 'a-darts', created_at: at }),
        row('p1', { team_id: 'gray', points: 3, source: 'placement', challenge_id: 'a-darts', created_at: at }),
      ],
      names,
      home,
    );
    expect(f.entries).toEqual([{ id: 'p1', teamId: 'gray', title: '1st Gray Team +3, 2nd Red Team +2', label: 'Darts', group: 'stop-a', at }]);
  });

  it('puts bonus rows apart, sums bingo per team, and keeps points of deleted challenges', () => {
    const f = scoreFeed(
      [
        row('b1', { source: 'bonus', points: -2, note: 'Late', challenge_id: null }),
        row('g1', { source: 'bingo', team_id: 'gray', points: 3, challenge_id: null }),
        row('g2', { source: 'blackout', team_id: 'gray', points: 5, challenge_id: null }),
        row('o3', { note: 'Pinball', challenge_id: 'gone' }),
      ],
      names,
      home,
    );
    expect(f.entries.map(({ id, title, label, group }) => ({ id, title, label, group }))).toEqual([
      { id: 'o3', title: '+2 Red Team: Pinball', label: null, group: 'deleted' },
      { id: 'b1', title: '-2 Red Team: Late', label: null, group: 'bonus' },
    ]);
    expect(f.bingo).toEqual({ gray: 8 });
  });
});
