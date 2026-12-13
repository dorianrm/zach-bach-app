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

// One award Dorian can remove: `id` is one of its rows (the undo handle), `lines` say what it gave.
export type ScoreEntry = { id: string; lines: string[] };

export type ScoreGroups = {
  // Per challenge id still on the route, oldest first.
  byChallenge: Record<string, ScoreEntry[]>;
  // Bonus and take-away rows, oldest first.
  bonus: ScoreEntry[];
  // Points from challenges that were deleted from the route, oldest first.
  orphaned: ScoreEntry[];
  // Bingo and blackout points per team id. Guests earn them, so Scores only shows the total.
  bingo: Record<string, number>;
};

const PLACES = ['1st', '2nd', '3rd'];
const signed = (n: number) => `${n >= 0 ? '+' : ''}${n}`;

// Sorts the live awards into what the Scores tab shows. A placement is up to three rows
// written in one insert (same challenge, same created_at), so it is one entry.
export function scoreGroups(rows: AwardRow[], teamNames: Record<string, string>, challengeIds: Set<string>): ScoreGroups {
  const out: ScoreGroups = { byChallenge: {}, bonus: [], orphaned: [], bingo: {} };
  const name = (id: string) => teamNames[id] ?? 'Unknown team';
  const sorted = [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at) || b.points - a.points);
  const placements = new Map<string, ScoreEntry>();

  for (const r of sorted) {
    if (r.source === 'bingo' || r.source === 'blackout') {
      out.bingo[r.team_id] = (out.bingo[r.team_id] ?? 0) + r.points;
      continue;
    }
    if (r.source === 'bonus' || r.challenge_id === null) {
      out.bonus.push({ id: r.id, lines: [awardText(r.points, name(r.team_id), awardLabel(r))] });
      continue;
    }
    const onRoute = challengeIds.has(r.challenge_id);
    const list = onRoute ? (out.byChallenge[r.challenge_id] ??= []) : out.orphaned;
    if (r.source === 'placement') {
      const key = `${r.challenge_id}|${r.created_at}`;
      const entry = placements.get(key);
      const line = onRoute ? `${PLACES[entry?.lines.length ?? 0]} ${name(r.team_id)} ${signed(r.points)}` : awardText(r.points, name(r.team_id), awardLabel(r));
      // Any row of a placement works as its undo handle: the server finds the whole placement again.
      if (entry) {
        entry.lines.push(line);
        continue;
      }
      const fresh = { id: r.id, lines: [line] };
      placements.set(key, fresh);
      list.push(fresh);
      continue;
    }
    list.push({ id: r.id, lines: [onRoute ? `${name(r.team_id)} ${signed(r.points)}` : awardText(r.points, name(r.team_id), awardLabel(r))] });
  }
  return out;
}
