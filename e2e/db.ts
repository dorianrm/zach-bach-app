import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { crawlRows } from '../lib/crawl-rows';
import type { ItineraryEdits } from '../lib/itinerary';
import { ANYTIME, GUESTS, SLOT, STOPS, TEAMS, testDb } from './env';

// A client for one test database. Tests use this worker's own (db). The global setup loads
// fixtures into every database.
export function clientFor(slot: number) {
  const { url, key } = testDb(slot);
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
const db = clientFor(SLOT);

function check(label: string, error: unknown) {
  if (error) throw new Error(`${label}: ${JSON.stringify(error)}`);
}

// Replaces every team, guest, stop and challenge in the test database with the fixtures.
export async function loadFixtures(target = db) {
  const route = crawlRows(STOPS, ANYTIME);
  check('delete challenges', (await target.from('challenges').delete().not('id', 'is', null)).error);
  check('delete stops', (await target.from('stops').delete().not('id', 'is', null)).error);
  check('delete guests', (await target.from('guests').delete().not('id', 'is', null)).error);
  check('delete teams', (await target.from('teams').delete().not('id', 'is', null)).error);
  check('insert teams', (await target.from('teams').insert(TEAMS)).error);
  check('insert guests', (await target.from('guests').insert(GUESTS)).error);
  check('insert stops', (await target.from('stops').insert(route.stops)).error);
  check('insert challenges', (await target.from('challenges').insert(route.challenges)).error);
  // Open, so every file that visits /bingo finds a card. Tests of the closed tab close it.
  // Zach's surprise is off for every suite but its own, so Zach sees a plain site.
  check('surprise off', (await target.from('settings').upsert({ key: 'groom_surprise', value: false })).error);
  check('open bingo', (await target.from('settings').upsert({ key: 'bingo_mode', value: 'open' })).error);
}

// Puts the fixture route and teams back after a Crawl admin test edits them: every stop
// and challenge as in STOPS and ANYTIME, no ids marked removed, every guest on their
// fixture team. Guests keep their rows (PINs, cards).
export async function resetRouteAndTeams() {
  const route = crawlRows(STOPS, ANYTIME);
  check('delete challenges', (await db.from('challenges').delete().not('id', 'is', null)).error);
  check('delete stops', (await db.from('stops').delete().not('id', 'is', null)).error);
  check('insert stops', (await db.from('stops').insert(route.stops)).error);
  check('insert challenges', (await db.from('challenges').insert(route.challenges)).error);
  check('clear removed', (await db.from('settings').delete().eq('key', 'route_removed')).error);
  for (const g of GUESTS) {
    check('reset team', (await db.from('guests').update({ team_id: g.team_id }).eq('name', g.name)).error);
  }
}

export async function guestTeam(name: string): Promise<string | null> {
  const { data, error } = await db.from('guests').select('team_id').eq('name', name).single();
  check('guest team', error);
  return data!.team_id;
}

// Live awards of one team, oldest first, as [points, note].
export async function teamAwards(teamId: string): Promise<[number, string | null][]> {
  const { data, error } = await db.from('awards').select('points, note, created_at').eq('team_id', teamId).is('undone_at', null).order('created_at');
  check('team awards', error);
  return (data ?? []).map((a) => [a.points, a.note]);
}

// The route as the database holds it: stops in order with their challenge titles, and the
// ids the admin page deleted.
export async function routeNow(): Promise<{ stops: { name: string; managed: boolean; challenges: string[] }[]; removed: unknown }> {
  const [stops, challenges, removed] = await Promise.all([
    db.from('stops').select('id, name, admin_managed').order('sort'),
    db.from('challenges').select('stop_id, title').order('sort'),
    db.from('settings').select('value').eq('key', 'route_removed').maybeSingle(),
  ]);
  for (const r of [stops, challenges, removed]) check('route', r.error);
  return {
    stops: (stops.data ?? []).map((st) => ({
      name: st.name,
      managed: st.admin_managed,
      challenges: (challenges.data ?? []).filter((c) => c.stop_id === st.id).map((c) => c.title),
    })),
    removed: removed.data?.value ?? null,
  };
}

// Clears every PIN and lock, so each test starts from "nobody has joined".
export async function resetPins() {
  const { error } = await db
    .from('guests')
    .update({ pin_enc: null, failed_attempts: 0, locked_until: null, admin_failed_attempts: 0, admin_locked_until: null })
    .not('id', 'is', null);
  check('reset pins', error);
}

export async function guestId(name: string): Promise<string> {
  const { data, error } = await db.from('guests').select('id').eq('name', name).single();
  check('guest id', error);
  return data!.id;
}

// Stores a guest PIN the way /join does. Returns the guest id and the stored value.
// Sets a guest's wrong-PIN count, so a lockout test starts near the limit.
// The last tries still go through /join and claim_pin_try().
export async function setFailedAttempts(name: string, count: number) {
  check('set failed attempts', (await db.from('guests').update({ failed_attempts: count }).eq('name', name)).error);
}

// Sends `count` PIN tries for a guest at the same moment, the way a burst of parallel sign-in
// POSTs reaches the database. Returns how many the lock let through.
export async function claimTriesAtOnce(fn: 'claim_pin_try' | 'claim_admin_try', name: string, count: number): Promise<number> {
  const id = await guestId(name);
  const results = await Promise.all(Array.from({ length: count }, () => db.rpc(fn, { p_guest: id }).single<{ allowed: boolean }>()));
  for (const r of results) check(fn, r.error);
  return results.filter((r) => r.data!.allowed).length;
}

export async function setGuestPin(name: string, pinEnc: string): Promise<{ id: string; isAdmin: boolean }> {
  const { data, error } = await db.from('guests').update({ pin_enc: pinEnc }).eq('name', name).select('id, is_admin').single();
  check('set guest pin', error);
  return { id: data!.id, isAdmin: data!.is_admin };
}

// Crawl admin's Locked switch (settings.crawl_final).
export async function setCrawlFinal(final: boolean) {
  check('crawl final', (await db.from('settings').upsert({ key: 'crawl_final', value: final })).error);
}

// Hides the teams and stops again, clears every award and the final, so each crawl test
// starts before the reveal.
export async function resetCrawl() {
  // Separate tables, so the three calls run at the same time.
  const [awards, stops, challenges, settings] = await Promise.all([
    db.from('awards').delete().not('id', 'is', null),
    db.from('stops').update({ revealed_at: null, skipped: false }).not('id', 'is', null),
    db.from('challenges').update({ skipped: false }).not('id', 'is', null),
    db.from('settings').upsert([
      { key: 'teams_revealed', value: false },
      { key: 'crawl_final', value: false },
    ]),
  ]);
  check('clear awards', awards.error);
  check('hide stops', stops.error);
  check('turn challenges on', challenges.error);
  check('reset settings', settings.error);
}

// Deletes every photo row and every file in the test bucket. Files are listed per guest
// folder, because a failed test can leave files with no row.
export async function resetPhotos() {
  check('delete photos', (await db.from('photos').delete().not('id', 'is', null)).error);
  const bucket = db.storage.from('photos');
  // Lists every folder at the same time, then removes the files 1000 at a time (the Storage limit).
  const folders = await listAll('');
  const lists = await Promise.all(folders.map((folder) => listAll(folder)));
  const paths = lists.flatMap((names, i) => names.map((name) => `${folders[i]}/${name}`));
  for (let i = 0; i < paths.length; i += 1000) {
    check('remove files', (await bucket.remove(paths.slice(i, i + 1000))).error);
  }
}

// Every name in a folder of the test bucket. Storage lists at most 1000 per call.
async function listAll(folder: string): Promise<string[]> {
  const names: string[] = [];
  for (;;) {
    const page = await db.storage.from('photos').list(folder, { limit: 1000, offset: names.length });
    check('list files', page.error);
    names.push(...page.data!.map((f) => f.name));
    if (page.data!.length < 1000) return names;
  }
}

// The organizer's Plan view switch (settings.plan_view).
export async function setPlanView(view: 'auto' | 'live' | 'before') {
  check('plan view', (await db.from('settings').upsert({ key: 'plan_view', value: view })).error);
}

// Zach's surprise switch (settings.groom_surprise).
export async function setSurprise(on: boolean) {
  check('surprise', (await db.from('settings').upsert({ key: 'groom_surprise', value: on })).error);
}

// The organizer's itinerary edits (settings.itinerary_edits). Null removes the row: no edits.
export async function setItineraryEdits(value: ItineraryEdits | null) {
  const result = value
    ? await db.from('settings').upsert({ key: 'itinerary_edits', value })
    : await db.from('settings').delete().eq('key', 'itinerary_edits');
  check('itinerary edits', result.error);
}

// The organizer's upload switch (settings.uploads_mode).
export async function setUploadMode(mode: 'hidden' | 'open' | 'locked') {
  check('upload mode', (await db.from('settings').upsert({ key: 'uploads_mode', value: mode })).error);
}

// The organizer's upload block list (settings.uploads_blocked). Empty blocks nobody.
export async function setUploadBlocked(ids: string[]) {
  check('upload blocked', (await db.from('settings').upsert({ key: 'uploads_blocked', value: ids })).error);
}

// The launch checklist ticks (settings.launch_checklist). Removes the row: nothing ticked.
export async function clearLaunchTicks() {
  check('launch ticks', (await db.from('settings').delete().eq('key', 'launch_checklist')).error);
}

export async function photosOf(name: string) {
  const { data, error } = await db
    .from('photos')
    .select('path, thumb_path, caption, taken_at, tag, hidden, guests!inner(name)')
    .eq('guests.name', name);
  check('photos of', error);
  return data!;
}

// Size in bytes of a file in the test bucket.
export async function fileSize(path: string): Promise<number> {
  const { data, error } = await db.storage.from('photos').download(path);
  check('download', error);
  return data!.size;
}

// Deletes every bingo card and bingo award (lines and blackout), so each bingo test starts before anyone opened /bingo.
// Opens bingo again, in case a test closed it.
export async function resetBingo() {
  check('clear bingo cards', (await db.from('bingo_cards').delete().not('guest_id', 'is', null)).error);
  check('clear bingo awards', (await db.from('awards').delete().in('source', ['bingo', 'blackout'])).error);
  await setBingoMode('open');
}

// The organizer's bingo switch (settings.bingo_mode).
export async function setBingoMode(mode: 'hidden' | 'open' | 'locked') {
  check('set bingo mode', (await db.from('settings').upsert({ key: 'bingo_mode', value: mode })).error);
}

// A card with the top row marked, written straight to the database, for claim tests.
export async function giveFullLine(name: string) {
  const marks = Array.from({ length: 25 }, (_, i) => i < 5 || i === 12);
  const tile_order = Array.from({ length: 24 }, (_, i) => i);
  check('insert card', (await db.from('bingo_cards').insert({ guest_id: await guestId(name), tile_order, marks })).error);
}

// A card with all 24 tiles marked (a blackout, which also has every line), for claim tests.
export async function giveFullCard(name: string) {
  const marks = Array.from({ length: 25 }, () => true);
  const tile_order = Array.from({ length: 24 }, (_, i) => i);
  check('insert card', (await db.from('bingo_cards').insert({ guest_id: await guestId(name), tile_order, marks })).error);
}

// A card with only the free center marked, for tests that mark tiles the way a guest does.
export async function giveEmptyCard(name: string) {
  const marks = Array.from({ length: 25 }, (_, i) => i === 12);
  const tile_order = Array.from({ length: 24 }, (_, i) => i);
  check('insert card', (await db.from('bingo_cards').insert({ guest_id: await guestId(name), tile_order, marks })).error);
}

// Same as a guest's taps, one after another, so the call times (0010) follow this order.
export async function markTiles(name: string, positions: number[]) {
  const id = await guestId(name);
  for (const p of positions) check('mark tile', (await db.rpc('set_bingo_mark', { p_guest: id, p_position: p, p_marked: true })).error);
}

// Same as a guest's tap, for a line that breaks after Dorian loaded the admin page.
export async function unmarkTile(name: string, position: number) {
  check('unmark tile', (await db.rpc('set_bingo_mark', { p_guest: await guestId(name), p_position: position, p_marked: false })).error);
}

export async function claimBingoPlace(name: string): Promise<number | null> {
  const { data, error } = await db.rpc('claim_bingo_place', { p_guest: await guestId(name) });
  check('claim bingo place', error);
  return data;
}

// Dorian's hand-given place, as "Change place" gives it. The guest needs a card first.
export async function assignBingoPlace(name: string, place: number) {
  check('assign bingo place', (await db.rpc('assign_bingo_place', { p_guest: await guestId(name), p_place: place })).error);
}

export async function claimBingoBlackout(name: string): Promise<boolean> {
  const { data, error } = await db.rpc('claim_bingo_blackout', { p_guest: await guestId(name) });
  check('claim bingo blackout', error);
  return data;
}

export async function removeBingoBlackout(name: string): Promise<boolean> {
  const { data, error } = await db.rpc('remove_bingo_blackout', { p_guest: await guestId(name) });
  check('remove bingo blackout', error);
  return data;
}

// The guest holding the blackout, or null.
export async function blackoutHolder(): Promise<string | null> {
  const { data, error } = await db.from('bingo_cards').select('guests!inner(name)').not('blackout_at', 'is', null);
  check('blackout holder', error);
  const row = data?.[0] as unknown as { guests: { name: string } } | undefined;
  return row?.guests.name ?? null;
}

// Live blackout rows only: a removed blackout is undone, not deleted.
export async function blackoutAwards(): Promise<{ team_id: string; points: number; note: string }[]> {
  const { data, error } = await db.from('awards').select('team_id, points, note').eq('source', 'blackout').is('undone_at', null);
  check('blackout awards', error);
  return data!;
}

// Live bingo rows only: a removed win is undone, not deleted.
export async function bingoAwards(): Promise<{ team_id: string; points: number; note: string }[]> {
  const { data, error } = await db
    .from('awards')
    .select('team_id, points, note')
    .eq('source', 'bingo')
    .is('undone_at', null)
    .order('points', { ascending: false });
  check('bingo awards', error);
  return data!;
}

// A photo row with both files in the bucket, as if the guest had uploaded it.
export async function seedPhoto(
  name: string,
  jpeg: Buffer,
  fields: { caption?: string; tag?: string; hidden?: boolean; created_at?: string } = {},
): Promise<{ id: string; path: string; thumbPath: string }> {
  const guest = await guestId(name);
  const id = randomUUID();
  const path = `${guest}/${id}.jpg`;
  const thumbPath = `${guest}/${id}-thumb.jpg`;
  const bucket = db.storage.from('photos');
  for (const p of [path, thumbPath]) {
    check('upload', (await bucket.upload(p, jpeg, { contentType: 'image/jpeg' })).error);
  }
  check(
    'insert photo',
    (await db.from('photos').insert({ id, guest_id: guest, path, thumb_path: thumbPath, ...fields })).error,
  );
  return { id, path, thumbPath };
}

// Gallery rows only, no files, for counts past the database's 1000-row page. All saved in the
// same instant, so a paged read must use the id to know where the next page starts.
export async function seedPhotoRows(name: string, count: number) {
  const guest = await guestId(name);
  const created_at = new Date(Date.now() - 60_000).toISOString();
  const rows = Array.from({ length: count }, () => {
    const id = randomUUID();
    return { id, guest_id: guest, path: `${guest}/${id}.jpg`, thumb_path: `${guest}/${id}-thumb.jpg`, created_at };
  });
  check('insert photo rows', (await db.from('photos').insert(rows)).error);
}

// Every file in a guest's folder in the test bucket.
export async function filesOf(name: string): Promise<string[]> {
  return listAll(await guestId(name));
}

// Bare files in a guest's folder with no gallery row, as a stuck or cut-off upload leaves them.
export async function seedFiles(name: string, count: number) {
  const guest = await guestId(name);
  const bucket = db.storage.from('photos');
  for (let i = 0; i < count; i += 50) {
    await Promise.all(
      Array.from({ length: Math.min(50, count - i) }, async () =>
        check('upload', (await bucket.upload(`${guest}/${randomUUID()}.jpg`, Buffer.from('x'), { contentType: 'image/jpeg' })).error),
      ),
    );
  }
}

export async function fileExists(path: string): Promise<boolean> {
  const { data, error } = await db.storage.from('photos').exists(path);
  if (error && !data) return false;
  return data;
}

export async function setTeamsRevealed(value: boolean) {
  check('set teams revealed', (await db.from('settings').upsert({ key: 'teams_revealed', value })).error);
}

// An award row written straight to the database, for rows the admin page cannot make yet (bingo, T7).
export async function insertAward(row: {
  team_id: string;
  points: number;
  source: string;
  note?: string;
  challenge_id?: string;
  created_at?: string;
}) {
  check('insert award', (await db.from('awards').insert(row)).error);
}

// A stop as the Route tab writes one (admin-managed, last), and a content stop id marked deleted
// there, for tests that start from an edited route.
export async function editRouteAsAdmin(stop: { id: string; name: string }, removedId: string) {
  check('add managed stop', (await db.from('stops').insert({ ...stop, address: 'Somewhere', sort: 99, admin_managed: true })).error);
  check('mark removed', (await db.from('settings').upsert({ key: 'route_removed', value: [removedId] })).error);
}

// Reveals one stop by id, for tests that start mid-crawl.
export async function revealStop(id: string) {
  check('reveal stop', (await db.from('stops').update({ revealed_at: new Date().toISOString() }).eq('id', id)).error);
}

// The award_challenge function, as the Crawl admin's award action calls it.
export async function awardChallenge(challengeId: string, teamId: string, count = 1) {
  const { data, error } = await db
    .rpc('award_challenge', { p_challenge: challengeId, p_team: teamId, p_count: count })
    .single<{ status: string; given: number; total: number; holder: string | null }>();
  check('award challenge', error);
  return data!;
}

// Live award rows for one challenge, as [team, points].
export async function challengeAwards(challengeId: string): Promise<[string, number][]> {
  const { data, error } = await db.from('awards').select('team_id, points').eq('challenge_id', challengeId).is('undone_at', null);
  check('challenge awards', error);
  return (data ?? []).map((a) => [a.team_id, a.points]);
}

export async function undoChallengeAwards(challengeId: string) {
  check('undo challenge', (await db.from('awards').update({ undone_at: new Date().toISOString() }).eq('challenge_id', challengeId)).error);
}

export async function bingoCardCount(): Promise<number> {
  const { count, error } = await db.from('bingo_cards').select('guest_id', { count: 'exact', head: true });
  check('count bingo cards', error);
  return count!;
}
