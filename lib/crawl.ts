import 'server-only';
import type { Category, ChallengeKind } from '@/content/crawl';
import { awardLabel, awardText, type AwardSource } from './awards';
import { db } from './db';
import { setting as read } from './settings';
import { standings, type Standing } from './scores';
import { formatInstant } from './time';

// `max` is the per-team cap of a 'per_member' challenge, else null. `details` is one line of
// rules under the title. `items` is a hunt's checklist, else null.
export type ChallengeView = {
  id: string;
  title: string;
  points: number;
  kind: ChallengeKind;
  max: number | null;
  category: Category;
  details: string | null;
  items: string[] | null;
  skipped: boolean; // Off: hidden from guests and from the award lists.
};
export type StopView = {
  id: string;
  name: string;
  address: string;
  note: string | null;
  revealed: boolean;
  revealedAt: string | null; // For the recap: points with no stop count toward the stop current then.
  skipped: boolean;
  challenges: ChallengeView[];
};

// What guest phones poll from GET /api/state. Before the reveal it holds no rosters, scores
// or stops, so a guest cannot read them early from the network tab. After it, only revealed
// stops are sent: the last one is the current stop. Not even the count of the stops still to
// come is sent: the route shows only "?" for the next one.
export type CrawlState =
  | { teamsRevealed: false }
  | {
      teamsRevealed: true;
      standings: Standing[];
      stops: StopView[];
      anytime: ChallengeView[];
      crawlFinal: boolean;
    };

async function setting(key: string): Promise<boolean> {
  return (await read(key)) === true;
}

export const teamsRevealed = () => setting('teams_revealed');
export const crawlFinal = () => setting('crawl_final');
// What every action that would change points says once the crawl is final.
export const FINAL_ERROR = 'The crawl is final. Points are locked.';

// The Crawl admin switch, read from the two settings above: Hidden, Open (revealed) or Locked
// (final). Hidden wins when teams are not revealed, so guests never see a final before the reveal.
export const CRAWL_MODES = ['hidden', 'open', 'locked'] as const;
export type CrawlMode = (typeof CRAWL_MODES)[number];
export const toCrawlMode = (revealed: boolean, final: boolean): CrawlMode =>
  !revealed ? 'hidden' : final ? 'locked' : 'open';

// Rosters and totals for every team. Admin pages read this before the reveal too.
export async function loadStandings(): Promise<Standing[]> {
  const [teams, awards, guests] = await Promise.all([
    db().from('teams').select('id, name, color, sort'),
    db().from('awards').select('id, team_id, points, source, note, challenge_id, created_at, undone_at').is('undone_at', null),
    db().from('guests').select('name, team_id'),
  ]);
  for (const r of [teams, awards, guests]) if (r.error) throw r.error;
  return standings(teams.data ?? [], awards.data ?? [], guests.data ?? []);
}

// Every stop in route order, revealed or not, with its challenges, plus the anytime
// challenges. Stops that are on come first, then the off ones, each in sort order. Admin pages read all of it. Guests get only the revealed stops.
export async function loadRoute(): Promise<{ stops: StopView[]; anytime: ChallengeView[] }> {
  const [stops, challenges] = await Promise.all([
    db().from('stops').select('id, name, address, note, revealed_at, skipped').order('skipped').order('sort'),
    db().from('challenges').select('id, stop_id, title, points, kind, max_points, category, details, items, skipped').order('sort'),
  ]);
  for (const r of [stops, challenges]) if (r.error) throw r.error;
  const view = (c: {
    id: string;
    title: string;
    points: number;
    kind: ChallengeKind;
    max_points: number | null;
    category: Category;
    details: string | null;
    items: string[] | null;
    skipped: boolean;
  }): ChallengeView => ({
    id: c.id,
    title: c.title,
    points: c.points,
    kind: c.kind,
    max: c.max_points,
    category: c.category,
    details: c.details,
    items: c.items,
    skipped: c.skipped,
  });
  return {
    stops: (stops.data ?? []).map((s) => ({
      id: s.id,
      name: s.name,
      address: s.address,
      note: s.note,
      revealed: s.revealed_at !== null,
      revealedAt: s.revealed_at,
      skipped: s.skipped,
      challenges: (challenges.data ?? []).filter((c) => c.stop_id === s.id).map(view),
    })),
    anytime: (challenges.data ?? []).filter((c) => c.stop_id === null).map(view),
  };
}

export async function crawlState(): Promise<CrawlState> {
  if (!(await teamsRevealed())) return { teamsRevealed: false };
  const [standings, route, final] = await Promise.all([loadStandings(), loadRoute(), crawlFinal()]);
  // Upcoming stops never leave the server, not even their count.
  // Challenges turned off never leave the server either.
  const on = (list: ChallengeView[]) => list.filter((c) => !c.skipped);
  const stops = route.stops.filter((s) => s.revealed).map((s) => ({ ...s, challenges: on(s.challenges) }));
  return { teamsRevealed: true, standings, stops, anytime: on(route.anytime), crawlFinal: final };
}

// One award Dorian can take back: every row of it (a placement is up to three rows, written
// in one insert, so they share created_at). `id` is its newest row, the handle the undo
// buttons send. Bingo rows (T7, and the blackout) come from guests, so undo skips them.
export type Undoable = { id: string; ids: string[]; text: string; time: string };

type UndoRow = {
  id: string;
  points: number;
  source: AwardSource;
  note: string | null;
  challenge_id: string | null;
  created_at: string;
  teams: unknown;
};

const liveGiven = () =>
  db()
    .from('awards')
    .select('id, points, source, note, challenge_id, created_at, teams (name)')
    .is('undone_at', null)
    .not('source', 'in', '(bingo,blackout)');

// Rows of one award, newest first: a placement's rows share challenge_id and created_at.
const sameAward = (a: UndoRow, b: UndoRow) =>
  a.id === b.id || (a.source === 'placement' && b.source === 'placement' && a.challenge_id === b.challenge_id && a.created_at === b.created_at);

function toUndoable(rows: UndoRow[]): Undoable {
  // awards.team_id points at one team, so Supabase returns an object here. The untyped
  // client cannot know that and guesses an array.
  const text = rows
    .map((r) => awardText(r.points, (r.teams as { name: string } | null)?.name ?? 'Unknown team', awardLabel(r)))
    .join(', ');
  return { id: rows[0].id, ids: rows.map((r) => r.id), text, time: formatInstant(rows[0].created_at) };
}

// The newest awards Dorian gave, newest first, at most `limit`. Each award has at most three
// rows, so 3 x limit rows always hold the first `limit` awards whole.
export async function recentUndoable(limit = 10): Promise<Undoable[]> {
  const { data, error } = await liveGiven()
    .order('created_at', { ascending: false })
    .order('points', { ascending: false })
    .limit(limit * 3);
  if (error) throw error;
  const groups: UndoRow[][] = [];
  for (const row of (data ?? []) as UndoRow[]) {
    const last = groups.at(-1);
    if (last && sameAward(last[0], row)) last.push(row);
    else groups.push([row]);
  }
  return groups.slice(0, limit).map(toUndoable);
}

// What "Undo last" takes back: the newest live award that Dorian gave.
export async function lastUndoable(): Promise<Undoable | null> {
  return (await recentUndoable(1))[0] ?? null;
}

// The live award that holds row `id`, whole, for Remove on Scores. Null
// when the row is gone, already undone or a bingo row.
export async function undoableById(id: string): Promise<Undoable | null> {
  const { data: row, error } = await liveGiven().eq('id', id).maybeSingle();
  if (error) throw error;
  if (!row) return null;
  if (row.source !== 'placement') return toUndoable([row as UndoRow]);
  // A deleted challenge leaves challenge_id null, and eq() never matches null.
  const sameChallenge = row.challenge_id === null ? liveGiven().is('challenge_id', null) : liveGiven().eq('challenge_id', row.challenge_id);
  const group = await sameChallenge.eq('created_at', row.created_at).order('points', { ascending: false });
  if (group.error) throw group.error;
  return toUndoable(group.data?.length ? (group.data as UndoRow[]) : [row as UndoRow]);
}
