import { describe, expect, it } from 'vitest';
import { adminId, ANYTIME, parseChallenge, parseStop } from './route-edit';

const base = { stop: 'kells', title: ' Pinball ', details: '', category: 'bar_game', kind: 'award', points: '2', max: '', items: '' };

describe('parseStop', () => {
  it('trims, and stores a blank note as null', () => {
    expect(parseStop({ name: ' Backup bar ', address: ' 1 Main St ', note: '  ' })).toEqual({ name: 'Backup bar', address: '1 Main St', note: null });
  });

  it('needs a name and an address', () => {
    expect(parseStop({ name: '', address: '1 Main St', note: '' })).toEqual({ error: 'Give the stop a name, up to 60 characters.' });
    expect(parseStop({ name: 'Bar', address: ' ', note: '' })).toEqual({ error: 'Give the stop an address, up to 120 characters.' });
  });
});

describe('parseChallenge', () => {
  it('reads an award challenge at a stop', () => {
    expect(parseChallenge(base)).toEqual({
      stop_id: 'kells',
      title: 'Pinball',
      details: null,
      category: 'bar_game',
      kind: 'award',
      points: 2,
      max_points: null,
      items: null,
    });
  });

  it('makes every anytime challenge all night, whatever category was sent', () => {
    expect(parseChallenge({ ...base, stop: ANYTIME, category: 'drink' })).toMatchObject({ stop_id: null, category: 'all_night' });
  });

  it('refuses all night at a stop', () => {
    expect(parseChallenge({ ...base, category: 'all_night' })).toEqual({ error: 'Pick Bar game, Drink or Walk.' });
  });

  it('stores 3 for head to head and 1 plus a cap for per member, ignoring the points field', () => {
    expect(parseChallenge({ ...base, kind: 'placement', points: 'x' })).toMatchObject({ points: 3, max_points: null });
    expect(parseChallenge({ ...base, kind: 'per_member', points: '9', max: '3' })).toMatchObject({ points: 1, max_points: 3 });
    expect(parseChallenge({ ...base, kind: 'per_member', max: '' })).toEqual({ error: 'The most members must be 1 to 20.' });
  });

  it('needs whole points from 1 to 20 for award and first', () => {
    for (const points of ['0', '21', '1.5', '']) {
      expect(parseChallenge({ ...base, kind: 'first', points })).toEqual({ error: 'Points must be 1 to 20.' });
    }
  });

  it('reads a checklist, one item per line, blank lines dropped', () => {
    expect(parseChallenge({ ...base, items: ' Shamrock \n\n Celtic knot\n' })).toMatchObject({ items: ['Shamrock', 'Celtic knot'] });
  });

  it('needs a stop, a title and a known kind', () => {
    expect(parseChallenge({ ...base, stop: '' })).toEqual({ error: 'Pick a stop, or Anytime.' });
    expect(parseChallenge({ ...base, title: '  ' })).toEqual({ error: 'Give the challenge a title, up to 60 characters.' });
    expect(parseChallenge({ ...base, kind: 'bonus' })).toEqual({ error: 'Pick how it scores.' });
  });
});

describe('adminId', () => {
  it('slugs the title behind an admin- prefix', () => {
    expect(adminId("Pac-Man's ghost!", 'ab12')).toBe('admin-pac-man-s-ghost-ab12');
    expect(adminId('!!!', 'ab12')).toBe('admin-row-ab12');
  });
});
