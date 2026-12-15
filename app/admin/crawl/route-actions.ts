'use server';

import { randomBytes } from 'node:crypto';
import { refresh, updateTag } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { CRAWL_TAG } from '@/lib/poll-cache';
import { adminId, parseChallenge, parseStop } from '@/lib/route-edit';
import type { AwardResult } from './actions';

// The Route tab: add, edit, delete and reorder stops and challenges from a phone. Every row
// written here is marked admin_managed, so `npm run seed` leaves it as it is (migration 0019).
// A deleted id goes into the 'route_removed' setting, so a re-seed does not bring it back.
// Revealed stops show the change on guest phones at their next poll.

const done = (message: string): AwardResult => {
  refresh();
  updateTag(CRAWL_TAG);
  return { message, at: Date.now() };
};
const fail = (error: string): AwardResult => ({ error, at: Date.now() });
const random = () => randomBytes(3).toString('hex');
const str = (v: FormDataEntryValue | null) => (typeof v === 'string' ? v : '');

async function markRemoved(ids: string[]) {
  const { data, error } = await db().from('settings').select('value').eq('key', 'route_removed').maybeSingle();
  if (error) throw error;
  const before = Array.isArray(data?.value) ? (data.value as string[]) : [];
  const { error: write } = await db()
    .from('settings')
    .upsert({ key: 'route_removed', value: [...new Set([...before, ...ids])] });
  if (write) throw write;
}

async function nextSort(table: 'stops' | 'challenges', stopId?: string | null): Promise<number> {
  let query = db().from(table).select('sort').order('sort', { ascending: false }).limit(1);
  if (stopId !== undefined) query = stopId === null ? query.is('stop_id', null) : query.eq('stop_id', stopId);
  const { data, error } = await query;
  if (error) throw error;
  return (data?.[0]?.sort ?? -1) + 1;
}

// New stop (no id): goes to the end of the route, hidden. Existing stop: name, address, note.
export async function saveStop(_prev: AwardResult, form: FormData): Promise<AwardResult> {
  await requireAdmin();
  const input = parseStop({ name: form.get('name'), address: form.get('address'), note: form.get('note') });
  if ('error' in input) return fail(input.error);
  const id = str(form.get('id'));
  if (id) {
    const { data, error } = await db()
      .from('stops')
      .update({ ...input, admin_managed: true })
      .eq('id', id)
      .select('id');
    if (error) throw error;
    if (!data?.length) return fail('That stop is no longer on the route.');
    return done(`${input.name} saved.`);
  }
  const { error } = await db()
    .from('stops')
    .insert({ id: adminId(input.name, random()), sort: await nextSort('stops'), ...input, admin_managed: true });
  if (error) throw error;
  return done(`${input.name} added to the end of the route.`);
}

// Only a hidden stop can go: a revealed one is on every phone. Its challenges go with it.
// Points already given stay with the teams.
export async function deleteStop(_prev: AwardResult, form: FormData): Promise<AwardResult> {
  await requireAdmin();
  const id = str(form.get('id'));
  const { data: stop, error } = await db().from('stops').select('id, name, revealed_at').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!stop) return fail('That stop is no longer on the route.');
  if (stop.revealed_at !== null) return fail(`${stop.name} is revealed. Hide it on Live first.`);
  const challenges = await db().from('challenges').select('id').eq('stop_id', id);
  if (challenges.error) throw challenges.error;
  await markRemoved([id, ...(challenges.data ?? []).map((c) => c.id)]);
  const { error: del } = await db().from('stops').delete().eq('id', id);
  if (del) throw del;
  return done(`${stop.name} deleted.`);
}

// Swaps an on stop with its on neighbor, both not revealed. Revealed stops keep their place,
// since guests saw them in that order and "Reveal next" follows it. Off stops sit after every
// on stop and do not move: turn one on first.
export async function moveStop(_prev: AwardResult, form: FormData): Promise<AwardResult> {
  await requireAdmin();
  const { data: stops, error } = await db().from('stops').select('id, name, sort, revealed_at, skipped').order('skipped').order('sort');
  if (error) throw error;
  const i = stops.findIndex((s) => s.id === form.get('id'));
  const j = form.get('direction') === 'up' ? i - 1 : i + 1;
  const [a, b] = [stops[i], stops[j]];
  if (!a || !b || a.revealed_at !== null || b.revealed_at !== null || a.skipped || b.skipped) return fail('Only hidden stops that are on can move, and only past other hidden stops that are on.');
  // Sorts may repeat after a re-seed, so swap positions, not just the two values.
  const [sa, sb] = a.sort === b.sort ? (j > i ? [a.sort + 1, a.sort] : [a.sort - 1, a.sort]) : [b.sort, a.sort];
  const first = await db().from('stops').update({ sort: sa, admin_managed: true }).eq('id', a.id);
  if (first.error) throw first.error;
  const second = await db().from('stops').update({ sort: sb, admin_managed: true }).eq('id', b.id);
  if (second.error) throw second.error;
  return done(`${a.name} moved ${j < i ? 'up' : 'down'}.`);
}

// New challenge (no id) goes last in its stop. An edit may move it to another stop (it goes
// last there). Its kind cannot change while it has live points, since they were scored the
// old way: remove them on Scores first.
export async function saveChallenge(_prev: AwardResult, form: FormData): Promise<AwardResult> {
  await requireAdmin();
  const input = parseChallenge({
    stop: form.get('stop'),
    title: form.get('title'),
    details: form.get('details'),
    category: form.get('category'),
    kind: form.get('kind'),
    points: form.get('points'),
    max: form.get('max'),
    items: form.get('items'),
  });
  if ('error' in input) return fail(input.error);
  if (input.stop_id !== null) {
    const stop = await db().from('stops').select('id').eq('id', input.stop_id).maybeSingle();
    if (stop.error) throw stop.error;
    if (!stop.data) return fail('That stop is no longer on the route.');
  }

  const id = str(form.get('id'));
  if (!id) {
    const { error } = await db()
      .from('challenges')
      .insert({ id: adminId(input.title, random()), sort: await nextSort('challenges', input.stop_id), ...input, admin_managed: true });
    if (error) throw error;
    return done(`${input.title} added.`);
  }

  const { data: old, error } = await db().from('challenges').select('stop_id, kind, sort').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!old) return fail('That challenge is no longer on the route.');
  if (old.kind !== input.kind) {
    const live = await db().from('awards').select('id', { count: 'exact', head: true }).eq('challenge_id', id).is('undone_at', null);
    if (live.error) throw live.error;
    if ((live.count ?? 0) > 0) return fail(`${input.title} already has points. Remove them on Scores, then change how it scores.`);
  }
  const sort = old.stop_id === input.stop_id ? old.sort : await nextSort('challenges', input.stop_id);
  const { error: write } = await db()
    .from('challenges')
    .update({ ...input, sort, admin_managed: true })
    .eq('id', id);
  if (write) throw write;
  return done(`${input.title} saved.`);
}

// Points already given stay with the teams, and lose the link to the challenge.
export async function deleteChallenge(_prev: AwardResult, form: FormData): Promise<AwardResult> {
  await requireAdmin();
  const id = str(form.get('id'));
  await markRemoved([id]);
  const { data, error } = await db().from('challenges').delete().eq('id', id).select('title');
  if (error) throw error;
  if (!data?.length) return fail('That challenge is no longer on the route.');
  return done(`${data[0].title} deleted. Points already given stay.`);
}

// Turns one challenge off or on. Off: guests do not see it and it leaves the award lists. A
// challenge with live points stays on, since those points would lose their row on every
// phone: remove them on Scores first.
export async function setChallengeSkipped(_prev: AwardResult, form: FormData): Promise<AwardResult> {
  await requireAdmin();
  const skipped = form.get('skipped') === 'true';
  const id = str(form.get('id'));
  const { data: challenge, error } = await db().from('challenges').select('id, title').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!challenge) return fail('That challenge is no longer on the route.');
  if (skipped) {
    const live = await db().from('awards').select('id', { count: 'exact', head: true }).eq('challenge_id', id).is('undone_at', null);
    if (live.error) throw live.error;
    if ((live.count ?? 0) > 0) return fail(`${challenge.title} already has points. Remove them on Scores, then turn it off.`);
  }
  const write = await db().from('challenges').update({ skipped, admin_managed: true }).eq('id', id);
  if (write.error) throw write.error;
  return done(`${challenge.title} turned ${skipped ? 'off' : 'on'}.`);
}

// Turns a stop off or on. Off: "Reveal next" skips it and it drops below every on stop. On: it
// joins the end of the on stops (a new last sort), so it can never land before a revealed stop.
// A revealed stop is on every phone, so it stays on.
export async function setStopSkipped(_prev: AwardResult, form: FormData): Promise<AwardResult> {
  await requireAdmin();
  const skipped = form.get('skipped') === 'true';
  const { data: stop, error } = await db().from('stops').select('id, name, revealed_at').eq('id', str(form.get('id'))).maybeSingle();
  if (error) throw error;
  if (!stop) return fail('That stop is gone.');
  if (stop.revealed_at !== null) return fail(`${stop.name} is revealed. Hide it on Live first.`);
  const update = skipped ? { skipped } : { skipped, sort: await nextSort('stops') };
  const write = await db().from('stops').update({ ...update, admin_managed: true }).eq('id', stop.id);
  if (write.error) throw write.error;
  return done(`${stop.name} turned ${skipped ? 'off' : 'on'}.`);
}
