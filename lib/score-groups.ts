import { awardLabel, awardText, type AwardSource } from './awards';

// One live award row, as the Scores tab on /admin/crawl reads it.
export type AwardRow = {
  id: string;
  team_id: string;
  points: number;
  source: AwardSource;
  note: string | null;
  challenge_id: string | null;
  created_at: string;
};

// One award Dorian can remove. `id` is one of its rows (the undo handle). `teamId` is the team
// it is about (a placement's winner). `label` is its challenge's title, if it is on the route.
// `group` says which filter shows it: the challenge's stop id or 'anytime', else 'bonus' or 'deleted'.
export type FeedEntry = { id: string; teamId: string; title: string; label: string | null; group: string; at: string };

export type ScoreFeed = {
  // Newest first, so the last thing given, the one most likely wrong, is at the top.
  entries: FeedEntry[];
  // Bingo and blackout points per team id. Guests earn them, so Scores only shows the total.
  bingo: Record<string, number>;
};

// Where each challenge on the route lives: its title and its stop id, or 'anytime'.
export type ChallengeHome = Record<string, { title: string; group: string }>;

const PLACES = ['1st', '2nd', '3rd'];
const signed = (n: number) => `${n >= 0 ? '+' : ''}${n}`;

// Turns the live awards into the Scores list. A placement is up to three rows written in one
// insert (same challenge, same created_at), so it is one entry.
export function scoreFeed(rows: AwardRow[], teamNames: Record<string, string>, home: ChallengeHome): ScoreFeed {
  const out: ScoreFeed = { entries: [], bingo: {} };
  const name = (id: string) => teamNames[id] ?? 'Unknown team';
  // Oldest first while building, so a placement's rows come in finishing order (best first).
  const sorted = [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at) || b.points - a.points);
  const placements = new Map<string, FeedEntry>();

  for (const r of sorted) {
    if (r.source === 'bingo' || r.source === 'blackout') {
      out.bingo[r.team_id] = (out.bingo[r.team_id] ?? 0) + r.points;
      continue;
    }
    const base = { id: r.id, teamId: r.team_id, at: r.created_at };
    if (r.source === 'bonus' || r.challenge_id === null) {
      out.entries.push({ ...base, title: awardText(r.points, name(r.team_id), awardLabel(r)), label: null, group: 'bonus' });
      continue;
    }
    const c = home[r.challenge_id];
    if (!c) {
      out.entries.push({ ...base, title: awardText(r.points, name(r.team_id), awardLabel(r)), label: null, group: 'deleted' });
      continue;
    }
    if (r.source === 'placement') {
      const key = `${r.challenge_id}|${r.created_at}`;
      const entry = placements.get(key);
      const place = PLACES[entry ? entry.title.split(', ').length : 0];
      const line = `${place} ${name(r.team_id)} ${signed(r.points)}`;
      // Any row of a placement works as its undo handle: the server finds the whole placement again.
      if (entry) {
        entry.title += `, ${line}`;
        continue;
      }
      const fresh = { ...base, title: line, label: c.title, group: c.group };
      placements.set(key, fresh);
      out.entries.push(fresh);
      continue;
    }
    out.entries.push({ ...base, title: `${signed(r.points)} ${name(r.team_id)}`, label: c.title, group: c.group });
  }
  out.entries.reverse();
  return out;
}
