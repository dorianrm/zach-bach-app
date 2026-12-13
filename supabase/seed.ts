// Loads content/guests.ts and content/crawl.ts into the database. Safe to re-run.
// Run: npm run seed  (reads SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from .env.local)
//
// - Teams, guests, stops and challenges are upserted. Guest PINs, failed attempts, locks
//   and stop reveals are never touched.
// - A guest's team is set only when the guest is new. After that, moves made on /admin/crawl
//   win: change a team there, not in content/guests.ts.
// - Stops and challenges added, edited or deleted on /admin/crawl stay as the admin page left
//   them (lib/crawl-rows.ts, routePlan).
// - Rows that are no longer in content/ are deleted, and the script lists them.

import { createClient } from '@supabase/supabase-js';
import { anytime, stops } from '../content/crawl.ts';
import { guests, teams } from '../content/guests.ts';
import { crawlRows, routePlan } from '../lib/crawl-rows.ts';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const teamIds = new Set(teams.map((t) => t.id));
for (const g of guests) {
  if (g.team && !teamIds.has(g.team)) throw new Error(`${g.name}: unknown team '${g.team}'`);
}

function check<T>(label: string, result: { data: T; error: unknown }): T {
  if (result.error) throw new Error(`${label}: ${JSON.stringify(result.error)}`);
  return result.data;
}

check(
  'upsert teams',
  await db.from('teams').upsert(teams.map((t, i) => ({ id: t.id, name: t.name, color: t.color, sort: i }))),
);

// Existing guests keep their team: Dorian moves players on /admin/crawl.
const before = new Set((check('list guests', await db.from('guests').select('name')) ?? []).map((g) => g.name));
const guestRow = (g: (typeof guests)[number]) => ({ name: g.name, is_admin: g.isAdmin ?? false, is_groom: g.isGroom ?? false });
const known = guests.filter((g) => before.has(g.name));
const added = guests.filter((g) => !before.has(g.name));
if (known.length > 0) check('upsert guests', await db.from('guests').upsert(known.map(guestRow), { onConflict: 'name' }));
if (added.length > 0) {
  check('insert guests', await db.from('guests').insert(added.map((g) => ({ ...guestRow(g), team_id: g.team ?? null }))));
}

const existingGuests = check('list guests', await db.from('guests').select('name')) ?? [];
const goneGuests = existingGuests.map((g) => g.name).filter((n) => !guests.some((g) => g.name === n));
if (goneGuests.length > 0) {
  check('delete guests', await db.from('guests').delete().in('name', goneGuests));
  console.log('Deleted guests:', goneGuests.join(', '));
}

const existingTeams = check('list teams', await db.from('teams').select('id')) ?? [];
const goneTeams = existingTeams.map((t) => t.id).filter((id) => !teamIds.has(id));
if (goneTeams.length > 0) {
  check('delete teams', await db.from('teams').delete().in('id', goneTeams));
  console.log('Deleted teams:', goneTeams.join(', '));
}

// Crawl: stops first, since challenges point at them. Then remove what content dropped:
// challenges before stops. Awards keep their points when a challenge goes away.
const removedSetting = check('read route_removed', await db.from('settings').select('value').eq('key', 'route_removed').maybeSingle());
const removed = Array.isArray(removedSetting?.value) ? (removedSetting.value as string[]) : [];
const plan = routePlan(
  crawlRows(stops, anytime),
  {
    stops: check('list stops', await db.from('stops').select('id, admin_managed')) ?? [],
    challenges: check('list challenges', await db.from('challenges').select('id, admin_managed')) ?? [],
  },
  removed,
);
if (plan.stops.length > 0) check('upsert stops', await db.from('stops').upsert(plan.stops));
if (plan.challenges.length > 0) check('upsert challenges', await db.from('challenges').upsert(plan.challenges));
if (plan.deleteChallenges.length > 0) {
  check('delete challenges', await db.from('challenges').delete().in('id', plan.deleteChallenges));
  console.log('Deleted challenges:', plan.deleteChallenges.join(', '));
}
if (plan.deleteStops.length > 0) {
  check('delete stops', await db.from('stops').delete().in('id', plan.deleteStops));
  console.log('Deleted stops:', plan.deleteStops.join(', '));
}

console.log(
  `Seeded ${teams.length} teams, ${guests.length} guests, ${plan.stops.length} stops and ${plan.challenges.length} challenges. Admin page edits kept.`,
);
