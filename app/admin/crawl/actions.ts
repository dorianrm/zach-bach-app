'use server';

import { refresh, updateTag } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { awardLabel, awardText, parseBonus, parsePlacement, topTie } from '@/lib/awards';
import { CRAWL_MODES, crawlFinal, lastUndoable, loadStandings, teamsRevealed } from '@/lib/crawl';
import { PLACEMENT_POINTS } from '@/lib/crawl-rows';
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
const FINAL_ERROR = 'The crawl is final. Points are locked.';

// "+N for team". The note is optional and shows in the team's history.
export async function bonus(_prev: AwardResult, form: FormData): Promise<AwardResult> {
  await requireAdmin();
  if (await crawlFinal()) return fail(FINAL_ERROR);
  const input = parseBonus(form.get('teamId'), form.get('points'), form.get('note'));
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

// Takes back the newest live award that Dorian gave. Never deletes: it sets undone_at, so
// history stays readable and the totals follow.
// A placement is one tap, so its rows are undone together.
export async function undoLast(): Promise<AwardResult> {
  await requireAdmin();
  if (await crawlFinal()) return fail(FINAL_ERROR);
  const last = await lastUndoable();
  if (!last) return fail('Nothing to undo.');

  // The undone_at guard means two taps that race cannot undo the same rows twice.
  const { data, error } = await db()
    .from('awards')
    .update({ undone_at: new Date().toISOString() })
    .in('id', last.ids)
    .is('undone_at', null)
    .select('id');
  if (error) throw error;
  if (!data?.length) return fail('Already undone. Check the scores.');
  refresh();
  updateTag(CRAWL_TAG);
  return { message: `Undid ${last.text}`, at: Date.now() };
}

type ChallengeRow = { id: string; title: string; points: number; kind: 'award' | 'placement' };

async function challenge(id: unknown): Promise<ChallengeRow | null> {
  if (typeof id !== 'string' || id === '') return null;
  const { data, error } = await db().from('challenges').select('id, title, points, kind').eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
}

// Award in 2 taps: pick the challenge, then tap the team. Gives the challenge's points.
export async function award(_prev: AwardResult, form: FormData): Promise<AwardResult> {
  await requireAdmin();
  if (await crawlFinal()) return fail(FINAL_ERROR);
  const c = await challenge(form.get('challengeId'));
  if (!c) return fail('Pick a challenge.');
  if (c.kind !== 'award') return fail('That one is head to head. Enter the placement.');
  const teamId = form.get('teamId');
  const name = typeof teamId === 'string' ? await teamName(teamId) : null;
  if (!name) return fail('Pick a team.');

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

async function revealedStops(): Promise<{ id: string; revealed_at: string | null }[]> {
  const { data, error } = await db().from('stops').select('id, revealed_at').order('sort');
  if (error) throw error;
  return data ?? [];
}

// Shows the next stop in route order on every phone. Refused before the teams reveal,
// because guests get no stops until then.
export async function revealNextStop(): Promise<void> {
  await requireAdmin();
  if (!(await teamsRevealed())) return;
  const next = (await revealedStops()).find((s) => s.revealed_at === null);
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

// Hides the newest revealed stop again, for a reveal tapped too early.
export async function hideLastStop(): Promise<void> {
  await requireAdmin();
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
