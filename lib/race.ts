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

export type Winner = { name: string; color: string };

// Who took a challenge so far. An award challenge lists every team that got it. A
// placement lists 1st place only. Empty while it is still open.
export function winners(list: Standing[], challengeId: string, kind: ChallengeKind): Winner[] {
  const scored = list
    .map((s) => ({ s, best: Math.max(-Infinity, ...s.history.filter((h) => h.challengeId === challengeId).map((h) => h.points)) }))
    .filter((x) => x.best > -Infinity);
  if (kind === 'placement') {
    const first = Math.max(...scored.map((x) => x.best));
    return scored.filter((x) => x.best === first).map((x) => ({ name: x.s.name, color: x.s.color }));
  }
  return scored.map((x) => ({ name: x.s.name, color: x.s.color }));
}
