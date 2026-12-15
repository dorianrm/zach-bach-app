import { describe, expect, it } from 'vitest';
import { anytime, stops, type Challenge } from '../content/crawl';
import { contentRosters, contentRoutePlan, crawlRows, routePlan } from './crawl-rows';

describe('crawlRows', () => {
  it('loads the content: stops in order, anytime challenges with no stop', () => {
    const rows = crawlRows(stops, anytime);
    expect(rows.stops.map((s) => [s.id, s.sort])).toEqual(stops.map((s, i) => [s.id, i]));
    expect(rows.challenges.filter((c) => c.stop_id === null).map((c) => c.id)).toEqual(anytime.map((c) => c.id));
  });

  it('stores 3 points for a placement challenge (1st place)', () => {
    const rows = crawlRows([{ id: 's', name: 'S', address: 'A', challenges: [{ id: 'p', title: 'P', kind: 'placement', category: 'bar_game' }] }], []);
    expect(rows.challenges[0]).toMatchObject({ id: 'p', stop_id: 's', sort: 0, points: 3, kind: 'placement', max_points: null });
  });

  it('refuses an award challenge with no points', () => {
    expect(() => crawlRows([], [{ id: 'x', title: 'X', kind: 'award', category: 'all_night' }])).toThrow(
      "x: 'award' challenges need whole points above 0",
    );
    expect(() => crawlRows([], [{ id: 'x', title: 'X', kind: 'award', points: 1.5, category: 'all_night' }])).toThrow();
    expect(() => crawlRows([], [{ id: 'x', title: 'X', kind: 'first', category: 'all_night' }])).toThrow(
      "x: 'first' challenges need whole points above 0",
    );
  });

  it('refuses a duplicate id across stops and challenges', () => {
    expect(() =>
      crawlRows([{ id: 'dup', name: 'S', address: 'A', challenges: [] }], [{ id: 'dup', title: 'X', kind: 'award', points: 1, category: 'all_night' }]),
    ).toThrow("Duplicate crawl id 'dup'");
  });

  it('stores 1 point and the cap for a per-member challenge', () => {
    const rows = crawlRows([{ id: 's', name: 'S', address: 'A', challenges: [{ id: 'd', title: 'D', kind: 'per_member', max: 3, category: 'drink' }] }], []);
    expect(rows.challenges[0]).toMatchObject({ id: 'd', points: 1, kind: 'per_member', max_points: 3, category: 'drink', details: null });
  });

  it('refuses a per-member challenge with no cap or with points, and a cap on any other kind', () => {
    const at = (c: object) => () => crawlRows([{ id: 's', name: 'S', address: 'A', challenges: [{ id: 'd', title: 'D', category: 'drink', ...c } as never] }], []);
    expect(at({ kind: 'per_member' })).toThrow("d: a 'per_member' challenge needs a whole max above 0");
    expect(at({ kind: 'per_member', max: 3, points: 2 })).toThrow("d: a 'per_member' challenge scores 1 per member, so it has no points");
    expect(at({ kind: 'award', points: 2, max: 3 })).toThrow("d: only a 'per_member' challenge has a max");
  });

  it('keeps all_night for anytime challenges only', () => {
    expect(() => crawlRows([], [{ id: 'x', title: 'X', kind: 'first', points: 2, category: 'bar_game' }])).toThrow('x: only an anytime');
    expect(() =>
      crawlRows([{ id: 's', name: 'S', address: 'A', challenges: [{ id: 'y', title: 'Y', kind: 'award', points: 1, category: 'all_night' }] }], []),
    ).toThrow('y: only an anytime');
  });

  it('keeps the details line, or stores null', () => {
    const rows = crawlRows([], [{ id: 'x', title: 'X', kind: 'first', points: 3, category: 'all_night', details: 'First squad only.' }]);
    expect(rows.challenges[0]).toMatchObject({ kind: 'first', points: 3, details: 'First squad only.' });
  });

  it('keeps a stop note and hunt items, or stores null', () => {
    const hunt: Challenge = { id: 'h', title: 'H', kind: 'placement', category: 'bar_game', items: ['Shamrock', 'Celtic knot'] };
    const rows = crawlRows([{ id: 's', name: 'S', address: 'A', note: 'Arcade bar.', challenges: [hunt, { id: 'p', title: 'P', kind: 'placement', category: 'bar_game' }] }], []);
    expect(rows.stops[0].note).toBe('Arcade bar.');
    expect(rows.challenges.map((c) => c.items)).toEqual([['Shamrock', 'Celtic knot'], null]);
    expect(crawlRows([{ id: 's', name: 'S', address: 'A', challenges: [] }], []).stops[0].note).toBeNull();
  });

  it('marks a stop with off as skipped, and every other stop as on', () => {
    const rows = crawlRows([{ id: 'a', name: 'A', address: 'X', challenges: [] }, { id: 'b', name: 'B', address: 'X', off: true, challenges: [] }], []);
    expect(rows.stops.map((s) => s.skipped)).toEqual([false, true]);
  });

  it('marks a challenge with off as skipped, and every other challenge as on', () => {
    const c = (id: string, off?: boolean): Challenge => ({ id, title: id, kind: 'placement', category: 'bar_game', off });
    const rows = crawlRows([{ id: 's', name: 'S', address: 'A', challenges: [c('a'), c('b', true)] }], []);
    expect(rows.challenges.map((r) => r.skipped)).toEqual([false, true]);
  });

  it('refuses an empty or blank hunt item list', () => {
    const at = (items: string[]) => () =>
      crawlRows([{ id: 's', name: 'S', address: 'A', challenges: [{ id: 'h', title: 'H', kind: 'placement', category: 'bar_game', items }] }], []);
    expect(at([])).toThrow('h: items need at least one, and none blank');
    expect(at(['Shamrock', ' '])).toThrow('h: items need at least one, and none blank');
  });
});

describe('routePlan', () => {
  const content = crawlRows(
    [
      { id: 'a', name: 'A', address: 'A st', challenges: [{ id: 'a-1', title: 'A1', kind: 'award', points: 1, category: 'bar_game' }] },
      { id: 'b', name: 'B', address: 'B st', challenges: [{ id: 'b-1', title: 'B1', kind: 'award', points: 1, category: 'bar_game' }] },
    ],
    [],
  );
  const row = (id: string, admin_managed = false) => ({ id, admin_managed });

  it('follows content when nothing was changed on the admin page', () => {
    const plan = routePlan(content, { stops: [row('a'), row('b'), row('old')], challenges: [row('a-1'), row('b-1')] }, []);
    expect(plan.stops.map((s) => s.id)).toEqual(['a', 'b']);
    expect(plan.challenges.map((c) => c.id)).toEqual(['a-1', 'b-1']);
    expect(plan.deleteStops).toEqual(['old']);
    expect(plan.deleteChallenges).toEqual([]);
  });

  it('never updates or deletes a row edited or added on the admin page', () => {
    const plan = routePlan(content, { stops: [row('a', true), row('b'), row('added', true)], challenges: [row('a-1', true), row('b-1'), row('added-1', true)] }, []);
    expect(plan.stops.map((s) => s.id)).toEqual(['b']);
    expect(plan.challenges.map((c) => c.id)).toEqual(['b-1']);
    expect(plan.deleteStops).toEqual([]);
    expect(plan.deleteChallenges).toEqual([]);
  });

  it('does not bring back a stop or challenge deleted on the admin page, nor the challenges of that stop', () => {
    const plan = routePlan(content, { stops: [row('a')], challenges: [row('a-1')] }, ['b', 'a-1']);
    expect(plan.stops.map((s) => s.id)).toEqual(['a']);
    expect(plan.challenges).toEqual([]);
  });
});

describe('contentRoutePlan', () => {
  const content = crawlRows(
    [{ id: 'a', name: 'A', address: 'A st', challenges: [{ id: 'a-1', title: 'A1', kind: 'award', points: 1, category: 'bar_game' }] }],
    [],
  );

  it('writes every content row, deleted ones too, and deletes rows added on the admin page', () => {
    const plan = contentRoutePlan(content, { stops: [{ id: 'added' }], challenges: [{ id: 'added-1' }] });
    expect(plan.stops.map((s) => s.id)).toEqual(['a']);
    expect(plan.challenges.map((c) => c.id)).toEqual(['a-1']);
    expect(plan.deleteStops).toEqual(['added']);
    expect(plan.deleteChallenges).toEqual(['added-1']);
  });

  it('writes content over rows edited on the admin page', () => {
    const plan = contentRoutePlan(content, { stops: [{ id: 'a' }], challenges: [{ id: 'a-1' }] });
    expect(plan.stops).toEqual(content.stops);
    expect(plan.challenges).toEqual(content.challenges);
    expect(plan.deleteStops).toEqual([]);
    expect(plan.deleteChallenges).toEqual([]);
  });
});

describe('contentRosters', () => {
  it('puts each guest on their content team, or on no team', () => {
    expect(contentRosters([{ name: 'Ann', team: 'red' }, { name: 'Bo' }])).toEqual([
      { name: 'Ann', team_id: 'red' },
      { name: 'Bo', team_id: null },
    ]);
  });
});
