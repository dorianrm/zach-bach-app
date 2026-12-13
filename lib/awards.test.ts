import { describe, expect, it } from 'vitest';
import { awardLabel, awardText, parseBonus, parseCount, parsePlacement, topTie } from './awards';

describe('parseBonus', () => {
  it('accepts a team, whole points and a note', () => {
    expect(parseBonus('red', '2', "  Groom's choice ")).toEqual({ teamId: 'red', points: 2, note: "Groom's choice" });
  });

  it('stores a blank note as null', () => {
    expect(parseBonus('red', '1', '   ')).toEqual({ teamId: 'red', points: 1, note: null });
    expect(parseBonus('red', '1', null)).toEqual({ teamId: 'red', points: 1, note: null });
  });

  it('needs a team', () => {
    expect(parseBonus(null, '2', '')).toEqual({ error: 'Pick a team.' });
    expect(parseBonus('', '2', '')).toEqual({ error: 'Pick a team.' });
  });

  it('refuses points that are not a whole number from 1 to 10', () => {
    for (const points of ['0', '-2', '11', '1.5', 'abc', '', null]) {
      expect(parseBonus('red', points, '')).toEqual({ error: 'Points must be 1 to 10.' });
    }
  });

  it('refuses a note over 60 characters', () => {
    expect(parseBonus('red', '1', 'x'.repeat(61))).toEqual({ error: 'Keep the note under 60 characters.' });
  });

  it('takes points away as a negative award, and only with a reason', () => {
    expect(parseBonus('red', '2', ' Skipped the walk ', 'take')).toEqual({ teamId: 'red', points: -2, note: 'Skipped the walk' });
    expect(parseBonus('red', '2', '  ', 'take')).toEqual({ error: 'Say why you take points away.' });
    expect(parseBonus('red', '-2', 'x', 'take')).toEqual({ error: 'Points must be 1 to 10.' });
  });
});

describe('award text', () => {
  it('uses the note, else the kind of award', () => {
    expect(awardLabel({ source: 'bonus', note: 'Tiebreaker' })).toBe('Tiebreaker');
    expect(awardLabel({ source: 'bonus', note: null })).toBe('Bonus');
    expect(awardLabel({ source: 'bingo', note: null })).toBe('Bingo');
  });

  it('reads like the toast', () => {
    expect(awardText(2, 'Red Team', "Groom's choice")).toBe("+2 Red Team: Groom's choice");
  });
});

describe('parsePlacement', () => {
  it('keeps the finishing order', () => {
    expect(parsePlacement(['gold', 'red', 'gray'])).toEqual(['gold', 'red', 'gray']);
  });

  it('allows a head-to-head with two teams', () => {
    expect(parsePlacement(['gray', 'red', ''])).toEqual(['gray', 'red']);
    expect(parsePlacement(['gray', 'red', null])).toEqual(['gray', 'red']);
  });

  it('needs 1st and 2nd', () => {
    expect(parsePlacement(['red', '', 'gray'])).toEqual({ error: 'Pick 1st and 2nd.' });
    expect(parsePlacement([null, null, null])).toEqual({ error: 'Pick 1st and 2nd.' });
  });

  it('refuses a team placed twice', () => {
    expect(parsePlacement(['red', 'red', ''])).toEqual({ error: 'A team can only place once.' });
    expect(parsePlacement(['red', 'gray', 'red'])).toEqual({ error: 'A team can only place once.' });
  });
});

describe('topTie', () => {
  const team = (name: string, total: number) => ({ name, total });

  it('is null with one clear leader', () => {
    expect(topTie([team('Red', 5), team('Gray', 4), team('Gold', 4)])).toBeNull();
  });

  it('lists every team tied at the top', () => {
    expect(topTie([team('Red', 5), team('Gray', 5), team('Gold', 5)])?.map((t) => t.name)).toEqual(['Red', 'Gray', 'Gold']);
    expect(topTie([team('Red', 5), team('Gray', 5), team('Gold', 1)])?.map((t) => t.name)).toEqual(['Red', 'Gray']);
  });

  it('counts 0 to 0 as a tie', () => {
    expect(topTie([team('Red', 0), team('Gray', 0)])).not.toBeNull();
  });
});

describe('parseCount', () => {
  it('takes a whole number from 1 to the cap', () => {
    expect(parseCount('1', 3)).toBe(1);
    expect(parseCount('3', 3)).toBe(3);
  });

  it('refuses 0, more than the cap, a fraction and a blank', () => {
    for (const bad of ['0', '4', '1.5', '', null]) expect(parseCount(bad, 3)).toEqual({ error: 'Pick 1 to 3 members.' });
  });
});
