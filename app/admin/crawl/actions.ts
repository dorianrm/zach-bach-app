'use server';

import { refresh, updateTag } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { awardLabel, awardText, parseBonus, parseCount, parsePlacement, topTie } from '@/lib/awards';
import { anytime, stops as contentStops, type ChallengeKind } from '@/content/crawl';
import { guests as contentGuests } from '@/content/guests';
import { CRAWL_MODES, crawlFinal, FINAL_ERROR, lastUndoable, loadStandings, teamsRevealed, undoableById, type Undoable } from '@/lib/crawl';
import { contentRosters, contentRoutePlan, crawlRows, PLACEMENT_POINTS } from '@/lib/crawl-rows';
import { db } from '@/lib/db';
import { CRAWL_TAG } from '@/lib/poll-cache';

// What the toast on /admin/crawl shows after an award or an undo. `at` makes each answer
// new, so the same text twice in a row still shows the toast again.
export type AwardResult = { message?: string; error?: string; at?: number };

async function teamName(teamId: string): Promise<string | null> {
  const { data, error } = await db().from('teams').select('name').eq('id', teamId).maybeSingle();
  if (error) throw error;
  return data?.name ?? null;
}

const fail = (error: string): AwardResult => ({ error, at: Date.now() });

// "+N for team" or "-N for team". The note is optional when adding and needed when taking
// away. It shows in the team's history.
export async function bonus(_prev: AwardResult, form: FormData): Promise<AwardResult> {
  await requireAdmin();
  if (await crawlFinal()) return fail(FINAL_ERROR);
  const input = parseBonus(form.get('teamId'), form.get('points'), form.get('note'), form.get('direction'));
  if ('error' in input) return { error: input.error, at: Date.now() };
  const name = await teamName(input.teamId);
  if (!name) return { error: 'That team no longer exists.', at: Date.now() };

  const { error } = await db()
    .from('awards')
    .insert({ team_id: input.teamId, points: input.points, source: 'bonus', note: input.note });
  if (error) throw error;
  refresh();
  updateTag(CRAWL_TAG);
  return { message: awardText(input.points, name, awardLabel({ source: 'bonus', note: input.note })), at: Date.now() };
}

// Moves a guest to another team, or to no team (teamId ''). Points already won stay with the
// old team: awards belong to teams, not players. Allowed after Locked too, since no points change.
export async function movePlayer(_prev: AwardResult, form: FormData): Promise<AwardResult> {
  await requireAdmin();
  const guestId = form.get('guestId');
  const teamId = form.get('teamId');
  if (typeof guestId !== 'string' || guestId === '' || typeof teamId !== 'string') return fail('Pick a player and a team.');
  const name = teamId === '' ? 'no team' : await teamName(teamId);
  if (!name) return fail('That team no longer exists.');
  const { data, error } = await db()
    .from('guests')
    .update({ team_id: teamId === '' ? null : teamId })
    .eq('id', guestId)
    .select('name')
    .maybeSingle();
  if (error) throw error;
  if (!data) return fail('That player is no longer on the list.');
  refresh();
  updateTag(CRAWL_TAG);
  return { message: `${data.name} moved to ${name}.`, at: Date.now() };
}

// Takes back one award. Never deletes: it sets undone_at, so history stays readable and the
// totals follow. A placement is one tap, so its rows are undone together.
async function undo(award: Undoable): Promise<AwardResult> {
  // The undone_at guard means two taps that race cannot undo the same rows twice.
  const { data, error } = await db()
    .from('awards')
    .update({ undone_at: new Date().toISOString() })
    .in('id', award.ids)
    .is('undone_at', null)
    .select('id');
  if (error) throw error;
  if (!data?.length) return fail('Already undone. Check the scores.');
  refresh();
  updateTag(CRAWL_TAG);
  return { message: `Undid ${award.text}`, at: Date.now() };
}

// The newest live award that Dorian gave.
export async function undoLast(): Promise<AwardResult> {
  await requireAdmin();
  if (await crawlFinal()) return fail(FINAL_ERROR);
  const last = await lastUndoable();
  if (!last) return fail('Nothing to undo.');
  return undo(last);
}

// Any award, by one of its rows (Remove on Scores). The server finds the whole award again,
// so a stale list can never undo half a placement or a bingo row.
export async function undoAward(_prev: AwardResult, form: FormData): Promise<AwardResult> {
  await requireAdmin();
  if (await crawlFinal()) return fail(FINAL_ERROR);
  const id = form.get('awardId');
  const award = typeof id === 'string' && id !== '' ? await undoableById(id) : null;
  if (!award) return fail('Already undone. Check the scores.');
  return undo(award);
}

type ChallengeRow = { id: string; title: string; points: number; kind: ChallengeKind; max_points: number | null; skipped: boolean };

async function challenge(id: unknown): Promise<ChallengeRow | null> {
  if (typeof id !== 'string' || id === '') return null;
  const { data, error } = await db().from('challenges').select('id, title, points, kind, max_points, skipped').eq('id', id).maybeSingle();
  if (error) throw error;
  // A challenge that is off cannot be scored: it is not on any phone or award list.
  return data?.skipped ? null : data;
}

type Awarded = { status: 'ok' | 'taken' | 'over_cap' | 'bad_count' | 'wrong_kind'; given: number; total: number; holder: string | null };

// Award in 2 taps: pick the challenge, then tap the team. Gives the challenge's points.
// 'first' and 'per_member' go through award_challenge, which checks the holder and the cap
// under a lock. A 'per_member' award also sends how many members did it.
export async function award(_prev: AwardResult, form: FormData): Promise<AwardResult> {
  await requireAdmin();
  if (await crawlFinal()) return fail(FINAL_ERROR);
  const c = await challenge(form.get('challengeId'));
  if (!c) return fail('Pick a challenge.');
  if (c.kind === 'placement') return fail('That one is head to head. Enter the placement.');
  const teamId = form.get('teamId');
  const name = typeof teamId === 'string' ? await teamName(teamId) : null;
  if (!name) return fail('Pick a team.');

  if (c.kind === 'first' || c.kind === 'per_member') {
    const max = c.max_points ?? 0;
    const count = c.kind === 'per_member' ? parseCount(form.get('count'), max) : 1;
    if (typeof count !== 'number') return fail(count.error);
    const { data, error } = await db()
      .rpc('award_challenge', { p_challenge: c.id, p_team: teamId, p_count: count })
      .single<Awarded>();
    if (error) throw error;
    if (data.status === 'taken') return fail(`${data.holder} already took ${c.title}.`);
    if (data.status === 'over_cap') {
      return fail(data.total >= max ? `${name} already has ${max} of ${max}.` : `${name} has ${data.total} of ${max}. Only ${max - data.total} left.`);
    }
    if (data.status !== 'ok') return fail('That award did not save. Try again.');
    refresh();
    updateTag(CRAWL_TAG);
    const label = c.kind === 'per_member' ? `${c.title} (${data.total} of ${max})` : c.title;
    return { message: awardText(data.given, name, label), at: Date.now() };
  }

  const { error } = await db()
    .from('awards')
    .insert({ team_id: teamId, challenge_id: c.id, points: c.points, source: 'challenge', note: c.title });
  if (error) throw error;
  refresh();
  updateTag(CRAWL_TAG);
  return { message: awardText(c.points, name, c.title), at: Date.now() };
}

const PLACES = ['1st', '2nd', '3rd'];

// Head to head: 3, 2 and 1 points. One insert, so the rows land together and share
// created_at, which is how undo finds them as one placement.
export async function placement(_prev: AwardResult, form: FormData): Promise<AwardResult> {
  await requireAdmin();
  if (await crawlFinal()) return fail(FINAL_ERROR);
  const c = await challenge(form.get('challengeId'));
  if (!c) return fail('Pick a challenge.');
  if (c.kind !== 'placement') return fail('That one is not head to head. Tap a team instead.');
  const order = parsePlacement([form.get('first'), form.get('second'), form.get('third')]);
  if ('error' in order) return fail(order.error);
  const names = await Promise.all(order.map(teamName));
  if (names.some((n) => n === null)) return fail('That team no longer exists.');

  const { error } = await db()
    .from('awards')
    .insert(
      order.map((teamId, i) => ({
        team_id: teamId,
        challenge_id: c.id,
        points: PLACEMENT_POINTS[i],
        source: 'placement',
        note: `${PLACES[i]}: ${c.title}`,
      })),
    );
  if (error) throw error;
  refresh();
  updateTag(CRAWL_TAG);
  return { message: `${c.title}: ${names.map((n, i) => `${PLACES[i]} ${n}`).join(', ')}`, at: Date.now() };
}

async function revealedStops(): Promise<{ id: string; revealed_at: string | null; skipped: boolean }[]> {
  const { data, error } = await db().from('stops').select('id, revealed_at, skipped').order('skipped').order('sort');
  if (error) throw error;
  return data ?? [];
}

// Shows the next stop in route order on every phone. Stops turned off are skipped. Refused before the teams reveal,
// because guests get no stops until then, and after the final, because the recap is built from the revealed stops.
export async function revealNextStop(): Promise<void> {
  await requireAdmin();
  if (!(await teamsRevealed()) || (await crawlFinal())) return;
  const next = (await revealedStops()).find((s) => s.revealed_at === null && !s.skipped);
  if (next) {
    const { error } = await db()
      .from('stops')
      .update({ revealed_at: new Date().toISOString() })
      .eq('id', next.id)
      .is('revealed_at', null);
    if (error) throw error;
  }
  refresh();
  updateTag(CRAWL_TAG);
}

// Hides the newest revealed stop again, for a reveal tapped too early. Refused after the final, like Reveal.
export async function hideLastStop(): Promise<void> {
  await requireAdmin();
  if (await crawlFinal()) return;
  const last = (await revealedStops()).filter((s) => s.revealed_at !== null).at(-1);
  if (last) {
    const { error } = await db().from('stops').update({ revealed_at: null }).eq('id', last.id);
    if (error) throw error;
  }
  refresh();
  updateTag(CRAWL_TAG);
}

// The Crawl switch: Hidden, Open or Locked in one tap, the same three words as Bingo and Photos.
// Hidden: rosters, scores and stops leave every phone ("Teams are revealed after Friday dinner."), and any final is cleared.
// Open: rosters and the scoreboard show, points unlock. From Locked this reopens the crawl, points stay.
// Locked: the crawl is final. Every phone shows the winner and points lock. A tie at the top is refused, so Zach can pick
// a tiebreaker and Dorian enters it as a +1 bonus first.
// Guest phones pick each change up on their next poll.
export async function setCrawlMode(_prev: AwardResult, form: FormData): Promise<AwardResult> {
  await requireAdmin();
  const mode = CRAWL_MODES.find((m) => m === form.get('mode'));
  if (!mode) return fail('Pick Hidden, Open or Locked.');
  if (mode === 'locked') {
    const tie = topTie(await loadStandings());
    if (tie) {
      const names = tie.map((t) => t.name).join(' and ');
      return fail(`${names} are tied at ${tie[0].total}. Play a tiebreaker, give the winner +1, then pick Locked.`);
    }
  }
  const wasFinal = await crawlFinal();
  const { error } = await db().from('settings').upsert([
    { key: 'teams_revealed', value: mode !== 'hidden' },
    { key: 'crawl_final', value: mode === 'locked' },
  ]);
  if (error) throw error;
  refresh();
  updateTag(CRAWL_TAG);
  const message = { hidden: 'Teams hidden.', open: wasFinal ? 'Crawl reopened.' : 'Teams revealed.', locked: 'Crawl locked. The winner shows.' }[mode];
  return { message, at: Date.now() };
}

// Back to before the crawl: teams and stops hidden, no final, every total at 0.
// Awards are marked undone, never deleted, so the points can still be recovered with SQL.
// Bingo head starts (T7) and the blackout stay: they come from the dinner cards and cannot be redone by hand.
export async function resetCrawl(): Promise<void> {
  await requireAdmin();
  const settings = await db().from('settings').upsert([
    { key: 'teams_revealed', value: false },
    { key: 'crawl_final', value: false },
  ]);
  if (settings.error) throw settings.error;
  const stops = await db().from('stops').update({ revealed_at: null }).not('revealed_at', 'is', null);
  if (stops.error) throw stops.error;
  const awards = await db()
    .from('awards')
    .update({ undone_at: new Date().toISOString() })
    .is('undone_at', null)
    .not('source', 'in', '(bingo,blackout)');
  if (awards.error) throw awards.error;
  refresh();
  updateTag(CRAWL_TAG);
}

// Reset crawl, then the route and the rosters as content/ has them: stops and challenges added
// on the admin page are deleted, edited and deleted ones are written back from content/crawl.ts,
// and every guest goes back to their team in content/guests.ts. Each step is safe to run again,
// so a second tap finishes a reset that failed halfway.
export async function fullResetCrawl(): Promise<void> {
  await resetCrawl();
  const [stopsNow, challengesNow] = await Promise.all([db().from('stops').select('id'), db().from('challenges').select('id')]);
  if (stopsNow.error) throw stopsNow.error;
  if (challengesNow.error) throw challengesNow.error;
  const plan = contentRoutePlan(crawlRows(contentStops, anytime), { stops: stopsNow.data, challenges: challengesNow.data });

  // Challenges before stops, since challenges point at stops. Awards keep their rows (already undone).
  if (plan.deleteChallenges.length > 0) {
    const { error } = await db().from('challenges').delete().in('id', plan.deleteChallenges);
    if (error) throw error;
  }
  if (plan.deleteStops.length > 0) {
    const { error } = await db().from('stops').delete().in('id', plan.deleteStops);
    if (error) throw error;
  }
  const stopsWrite = await db().from('stops').upsert(plan.stops.map((r) => ({ ...r, admin_managed: false })));
  if (stopsWrite.error) throw stopsWrite.error;
  const challengesWrite = await db().from('challenges').upsert(plan.challenges.map((r) => ({ ...r, admin_managed: false })));
  if (challengesWrite.error) throw challengesWrite.error;
  const removed = await db().from('settings').delete().eq('key', 'route_removed');
  if (removed.error) throw removed.error;

  const rosters = await Promise.all(
    contentRosters(contentGuests).map((g) => db().from('guests').update({ team_id: g.team_id }).eq('name', g.name)),
  );
  const failed = rosters.find((r) => r.error);
  if (failed) throw failed.error;
  refresh();
  updateTag(CRAWL_TAG);
}
