// The Crawl tab after Locked: the winner, the race stop by stop, the night in numbers, awards
// and each team's points by stop. Worked out from the standings and the revealed stops, so no
// stat is stored. Pure, so it is unit tested.

import type { Category, ChallengeKind } from '../content/crawl';
import { ordinal } from './ordinal';
import { placeOf, type HistoryLine, type Standing } from './scores';

export type RecapChallenge = { id: string; title: string; kind: ChallengeKind; category: Category; max: number | null };
// `revealedAt`: when Dorian revealed the stop. Points with no stop count toward the stop that
// was current when he gave them.
export type RecapStop = { id: string; name: string; revealedAt: string | null; challenges: RecapChallenge[] };

type TeamRef = { id: string; name: string; color: string };

// One point of the race chart per step: "Start" (bingo head starts and anything before Stop 1),
// then one per stop. `points` holds each team's running total after that step.
export type Race = {
  labels: string[];
  series: (TeamRef & { points: number[] })[];
  leadChanges: number;
  // The step from which the sole winner led to the end. 0: from the start. Null on a shared win.
  leadFrom: number | null;
};

export type Award = { id: 'kings' | 'best-stop' | 'comeback' | 'thirstiest' | 'bounties'; title: string; detail: string; teams: TeamRef[] };

export type KindTotal = { kind: 'placement' | 'open' | 'bounty' | 'bingo' | 'bonus'; points: number };
// `tag`: a placement's place ("1st"), "Bounty", or null. `count`: "3 of 4" for a per-member one.
export type RecapLine = { id: string; title: string; tag: string | null; count: string | null; points: number };
export type RecapGroup = { id: string; title: string; points: number; lines: RecapLine[] };
export type TeamRecap = Standing & { place: number; kinds: KindTotal[]; groups: RecapGroup[] };

export type Numbers = { points: number; challenges: number; drinkRounds: number; games: number };

export type Recap = {
  winners: Standing[];
  // Points between the winner and the next team. Null on a shared win or with one team.
  margin: number | null;
  race: Race | null; // Null before any stop.
  numbers: Numbers;
  awards: Award[];
  teams: TeamRecap[];
};

// "Kells Irish Pub" fits a chart label as "Kells".
export const shortStop = (name: string) => name.split(' ')[0];

const ref = (s: Standing): TeamRef => ({ id: s.id, name: s.name, color: s.color });

export function recap(list: Standing[], stops: RecapStop[], anytime: RecapChallenge[]): Recap {
  const where = new Map<string, { challenge: RecapChallenge; stop: number | null }>();
  stops.forEach((s, i) => s.challenges.forEach((c) => where.set(c.id, { challenge: c, stop: i })));
  for (const c of anytime) where.set(c.id, { challenge: c, stop: null });

  const challengeOf = (h: HistoryLine) => (h.challengeId ? where.get(h.challengeId)?.challenge : undefined);
  // The race step of one line: 0 is Start, 1 is Stop 1. Bingo is always a head start. A stop's
  // challenge counts at its stop, even when Dorian gave it later from Scores. Anything else
  // counts by time.
  const reveals = stops.map((s) => (s.revealedAt ? Date.parse(s.revealedAt) : Infinity));
  const stepOf = (h: HistoryLine): number => {
    if (h.source === 'bingo' || h.source === 'blackout') return 0;
    const stop = h.challengeId ? where.get(h.challengeId)?.stop : undefined;
    if (stop !== undefined && stop !== null) return stop + 1;
    const at = Date.parse(h.at);
    let step = 0;
    reveals.forEach((r, i) => {
      if (r <= at) step = i + 1;
    });
    return step;
  };

  const top = list[0]?.total ?? 0;
  const winners = list.length > 0 ? list.filter((s) => s.total === top) : [];
  const margin = winners.length === 1 && list.length > 1 ? top - list[1].total : null;

  // Running totals after each step.
  const steps = stops.length + 1;
  const series = list.map((s) => {
    const perStep = Array<number>(steps).fill(0);
    for (const h of s.history) perStep[stepOf(h)] += h.points;
    let run = 0;
    return { ...ref(s), perStep, points: perStep.map((p) => (run += p)) };
  });
  const leaderAt = (i: number): string | null => {
    const best = Math.max(...series.map((t) => t.points[i]));
    const at = series.filter((t) => t.points[i] === best);
    return at.length === 1 && best > 0 ? at[0].id : null;
  };
  const leaders = Array.from({ length: steps }, (_, i) => leaderAt(i));

  let race: Race | null = null;
  if (stops.length > 0 && list.length > 0) {
    let leadChanges = 0;
    let last: string | null = null;
    for (const l of leaders) {
      if (l === null) continue;
      if (last !== null && l !== last) leadChanges++;
      last = l;
    }
    let leadFrom: number | null = null;
    if (winners.length === 1) {
      // Plain loops, not findLastIndex or toReversed: older iPhones lack them.
      let lostAt = -1;
      leaders.forEach((l, i) => {
        if (l !== winners[0].id) lostAt = i;
      });
      leadFrom = lostAt + 1 < steps ? lostAt + 1 : null;
    }
    race = {
      labels: ['Start', ...stops.map((s) => shortStop(s.name))],
      series: series.map(({ id, name, color, points }) => ({ id, name, color, points })),
      leadChanges,
      leadFrom,
    };
  }

  // Counts per team, for the awards and the night in numbers.
  const firsts = new Map<string, number>();
  const bounties = new Map<string, number>();
  const drinks = new Map<string, number>();
  const played = new Set<string>();
  const games = new Set<string>();
  for (const s of list) {
    for (const h of s.history) {
      const c = challengeOf(h);
      if (!c) continue;
      played.add(c.id);
      if (c.kind === 'placement') {
        games.add(c.id);
        if (h.points === 3) firsts.set(s.id, (firsts.get(s.id) ?? 0) + 1);
      }
      if (c.kind === 'first') bounties.set(s.id, (bounties.get(s.id) ?? 0) + 1);
      if (c.kind === 'per_member' && c.category === 'drink') drinks.set(s.id, (drinks.get(s.id) ?? 0) + h.points);
    }
  }
  const sum = (m: Map<string, number>) => [...m.values()].reduce((n, v) => n + v, 0);

  // The teams with the most of `value`, when it is above 0. Every team on the same most shares it.
  const most = (value: (s: Standing) => number) => {
    const best = Math.max(0, ...list.map(value));
    return { best, teams: best > 0 ? list.filter((s) => value(s) === best).map(ref) : [] };
  };
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const awards: Award[] = [];
  const add = (id: Award['id'], title: string, m: { best: number; teams: TeamRef[] }, detail: string) => {
    if (m.teams.length > 0) awards.push({ id, title, detail, teams: m.teams });
  };

  const kings = most((s) => firsts.get(s.id) ?? 0);
  add('kings', 'Head-to-head kings', kings, `${plural(kings.best, 'win', 'wins')} of ${plural(games.size, 'game', 'games')}`);

  // The most one team scored at one stop. Teams on the same most at different stops share it.
  const stopBest = (s: Standing) => Math.max(0, ...(series.find((t) => t.id === s.id)?.perStep.slice(1) ?? []));
  const best = most(stopBest);
  const bestStops = new Set(best.teams.map((t) => series.find((x) => x.id === t.id)!.perStep.indexOf(best.best, 1)));
  add('best-stop', 'Best stop', best, bestStops.size === 1 ? `+${best.best} at ${stops[[...bestStops][0] - 1].name}` : `+${best.best} at one stop`);

  // The team that climbed most from its worst place after a stop to its final place.
  // Needs two stops: the place after the last stop is the final place.
  if (stops.length >= 2 && list.length >= 2) {
    const placeAt = (id: string, i: number) => {
      const mine = series.find((t) => t.id === id)!.points[i];
      return 1 + series.filter((t) => t.points[i] > mine).length;
    };
    const climbs = list.map((s) => {
      let worst = 0;
      let at = 1;
      for (let i = 1; i < steps - 1; i++) {
        const p = placeAt(s.id, i);
        if (p > worst) [worst, at] = [p, i];
      }
      const final = placeOf(list, s.id) ?? list.length;
      return { s, worst, at, final, climb: worst - final };
    });
    const climb = Math.max(0, ...climbs.map((c) => c.climb));
    const up = climbs.filter((c) => climb > 0 && c.climb === climb);
    if (up.length > 0) {
      const c = up[0];
      const from = c.worst === list.length ? 'Last' : ordinal(c.worst);
      awards.push({
        id: 'comeback',
        title: 'Comeback',
        detail: up.length === 1 ? `${from} after ${stops[c.at - 1].name}, ${ordinal(c.final)} at the end` : `Up ${plural(climb, 'place', 'places')}`,
        teams: up.map((u) => ref(u.s)),
      });
    }
  }

  const thirsty = most((s) => drinks.get(s.id) ?? 0);
  add('thirstiest', 'Thirstiest', thirsty, plural(thirsty.best, 'drink round', 'drink rounds'));

  const bountyTotal = [...where.values()].filter((w) => w.challenge.kind === 'first').length;
  const hunters = most((s) => bounties.get(s.id) ?? 0);
  add('bounties', 'Bounty hunters', hunters, `${hunters.best} of ${plural(bountyTotal, 'bounty', 'bounties')}`);

  const teams = list.map((s) => teamRecap(list, s, stops, anytime, challengeOf));

  return {
    winners,
    margin,
    race,
    numbers: { points: list.reduce((n, s) => n + s.total, 0), challenges: played.size, drinkRounds: sum(drinks), games: games.size },
    awards,
    teams,
  };
}

function kindOf(h: HistoryLine, c: RecapChallenge | undefined): KindTotal['kind'] {
  if (h.source === 'bingo' || h.source === 'blackout') return 'bingo';
  if (!c) return 'bonus';
  if (c.kind === 'placement') return 'placement';
  if (c.kind === 'first') return 'bounty';
  return 'open';
}

const KINDS: KindTotal['kind'][] = ['placement', 'open', 'bounty', 'bingo', 'bonus'];

// One team's card: points by kind, then every point grouped by where it came from, in route
// order. A per-member challenge is one line with its rows added up.
function teamRecap(
  list: Standing[],
  s: Standing,
  stops: RecapStop[],
  anytime: RecapChallenge[],
  challengeOf: (h: HistoryLine) => RecapChallenge | undefined,
): TeamRecap {
  const kinds = KINDS.map((kind) => ({
    kind,
    points: s.history.filter((h) => kindOf(h, challengeOf(h)) === kind).reduce((n, h) => n + h.points, 0),
  })).filter((k) => k.points !== 0);

  const forChallenge = (c: RecapChallenge): RecapLine | null => {
    const rows = s.history.filter((h) => h.challengeId === c.id);
    if (rows.length === 0) return null;
    const points = rows.reduce((n, h) => n + h.points, 0);
    return {
      id: c.id,
      title: c.title,
      tag: c.kind === 'placement' ? place(points) : c.kind === 'first' ? 'Bounty' : null,
      count: c.kind === 'per_member' && c.max !== null ? `${points} of ${c.max}` : null,
      points,
    };
  };
  const group = (id: string, title: string, lines: RecapLine[]): RecapGroup[] =>
    lines.length === 0 ? [] : [{ id, title, points: lines.reduce((n, l) => n + l.points, 0), lines }];
  // Oldest first, like the night went.
  const loose = (keep: (h: HistoryLine) => boolean) =>
    s.history
      .filter(keep)
      .reverse()
      .map((h) => ({ id: h.id, title: h.label, tag: null, count: null, points: h.points }));

  const groups = [
    ...group('start', 'Bingo head start', loose((h) => h.source === 'bingo' || h.source === 'blackout')),
    ...stops.flatMap((stop, i) =>
      group(
        stop.id,
        `${i + 1}. ${stop.name}`,
        stop.challenges.map(forChallenge).filter((l) => l !== null),
      ),
    ),
    ...group('anytime', 'All night', anytime.map(forChallenge).filter((l) => l !== null)),
    ...group('bonus', 'Bonus points', loose((h) => h.source !== 'bingo' && h.source !== 'blackout' && challengeOf(h) === undefined)),
  ];

  return { ...s, place: placeOf(list, s.id) ?? list.length, kinds, groups };
}

// A placement's points as the place: 3 is 1st, 1 is 3rd.
const place = (points: number) => (points >= 1 && points <= 3 ? ordinal(4 - points) : `+${points}`);
