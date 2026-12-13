// The race view on the Crawl tab, worked out from the standings. Pure, so it is unit tested.

import type { ChallengeKind } from '../content/crawl';
import { placeOf, type HistoryLine, type Standing } from './scores';

export type RaceRow = Standing & {
  place: number; // 1 for the leader. Teams on the same total share a place.
  behind: number; // Points behind the leader. 0 for the leader.
  bar: number; // Bar width, 0 to 100, relative to the leader.
  crown: boolean; // On every team in 1st, once someone has points.
  tiedFirst: boolean;
};

export function raceRows(list: Standing[]): RaceRow[] {
  const top = list[0]?.total ?? 0;
  const leaders = list.filter((s) => s.total === top).length;
  return list.map((s) => ({
    ...s,
    place: placeOf(list, s.id) ?? list.length,
    behind: top - s.total,
    // No one has points yet: every bar is empty, never a divide by zero.
    bar: top > 0 ? Math.min(100, Math.round((Math.max(0, s.total) / top) * 100)) : 0,
    crown: top > 0 && s.total === top,
    tiedFirst: leaders > 1 && s.total === top,
  }));
}

export type FeedLine = HistoryLine & { team: string; color: string };

// Every team's live awards in one list, newest first. A placement's rows share a time, so
// 1st comes before 2nd.
export function feed(list: Standing[]): FeedLine[] {
  return list
    .flatMap((s) => s.history.map((line) => ({ ...line, team: s.name, color: s.color })))
    .sort((x, y) => Date.parse(y.at) - Date.parse(x.at) || y.points - x.points);
}

// The one line next to the standings title: nothing yet, only bingo head starts, or the
// newest award.
export type Ticker = { kind: 'none' } | { kind: 'bingo' } | { kind: 'latest'; line: FeedLine };

export function ticker(list: Standing[]): Ticker {
  const lines = feed(list);
  if (lines.length === 0) return { kind: 'none' };
  if (lines.every((l) => l.source === 'bingo' || l.source === 'blackout')) return { kind: 'bingo' };
  return { kind: 'latest', line: lines[0] };
}

// A team's live points for one challenge. A per-member challenge adds up its rows.
export function pointsFor(team: Standing | undefined, challengeId: string): number {
  return team ? team.history.filter((h) => h.challengeId === challengeId).reduce((n, h) => n + h.points, 0) : 0;
}

export type Scorer = { id: string; name: string; color: string; points: number };

// The teams that scored a challenge, most points first. For a placement that is 1st, 2nd,
// 3rd (3, 2, 1 points). For a first-to challenge it is the one team that took it.
export function scorers(list: Standing[], challengeId: string): Scorer[] {
  return list
    .map((s) => ({ id: s.id, name: s.name, color: s.color, points: pointsFor(s, challengeId) }))
    .filter((s) => s.points > 0)
    .sort((x, y) => y.points - x.points);
}

type Scored = { kind: ChallengeKind; points: number; max: number | null };

// The most one team can score from these challenges: "Up to 15 pts" on the stop card.
// A placement stores 1st place (3 points). A per-member challenge scores up to its cap.
export function maxPoints(challenges: Scored[]): number {
  return challenges.reduce((n, c) => n + (c.kind === 'per_member' ? (c.max ?? 0) : c.points), 0);
}
