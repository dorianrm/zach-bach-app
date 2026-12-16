import 'server-only';
import { anytime, stops as contentStops } from '@/content/crawl';
import { guests as contentGuests } from '@/content/guests';
import { db } from './db';
import { parseBingoMode } from './bingo';
import { SURPRISE_KEY } from './groom';
import { parseEdits } from './itinerary';
import { parseTicks, LAUNCH_KEY } from './launch-items';
import { parseUploadMode, parseBlocked } from './photos';
import { setting } from './settings';

// A live check: the app reads its own state. 'ok' is ready to launch, 'todo' is not, 'info' is a
// number to look at that has no right answer.
export type LiveCheck = { id: string; title: string; detail: string; status: 'ok' | 'todo' | 'info'; href?: string };

// Env vars the live site needs. Only names are read, never values.
const ENV_NAMES = ['EVENT_CODE', 'ADMIN_PIN_HASH', 'SESSION_SECRET', 'PIN_ENCRYPTION_KEY', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'];

async function count(table: string): Promise<number> {
  const { count: n, error } = await db().from(table).select('*', { count: 'exact', head: true });
  if (error) throw error;
  return n ?? 0;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export async function loadLaunch(): Promise<{ checks: LiveCheck[]; ticks: string[] }> {
  const [stops, challenges, guests, liveAwards, cards, photos] = await Promise.all([
    db().from('stops').select('id, revealed_at, skipped'),
    db().from('challenges').select('id'),
    db().from('guests').select('name, team_id, pin_enc, is_admin'),
    db().from('awards').select('*', { count: 'exact', head: true }).is('undone_at', null),
    count('bingo_cards'),
    count('photos'),
  ]);
  for (const r of [stops, challenges, guests, liveAwards]) if (r.error) throw r.error;

  const [teamsRevealed, final, bingo, uploads, blockedRaw, view, surprise, editsRaw, ticksRaw] = await Promise.all([
    setting('teams_revealed'),
    setting('crawl_final'),
    setting('bingo_mode'),
    setting('uploads_mode'),
    setting('uploads_blocked'),
    setting('plan_view'),
    setting(SURPRISE_KEY),
    setting('itinerary_edits'),
    setting(LAUNCH_KEY),
  ]);

  const stopRows = stops.data ?? [];
  const guestRows = guests.data ?? [];
  const blocked = parseBlocked(blockedRaw).length;
  const edited = Object.keys(parseEdits(editsRaw).cards).length;
  const revealedStops = stopRows.filter((s) => s.revealed_at !== null).length;
  const live = liveAwards.count ?? 0;
  const noTeam = guestRows.filter((g) => !g.team_id).map((g) => g.name);
  // The organizer signs in with the admin PIN, so he has no guest PIN and is not counted.
  const players = guestRows.filter((g) => !g.is_admin);
  const joined = players.filter((g) => g.pin_enc !== null).length;

  const haveStops = new Set(stopRows.map((s) => s.id));
  const haveChallenges = new Set((challenges.data ?? []).map((c) => c.id));
  const missing =
    contentStops.filter((s) => !haveStops.has(s.id)).length +
    [...contentStops.flatMap((s) => s.challenges), ...anytime].filter((c) => !haveChallenges.has(c.id)).length;
  const haveGuests = new Set(guestRows.map((g) => g.name));
  const missingGuests = contentGuests.filter((g) => !haveGuests.has(g.name)).length;

  const missingEnv = ENV_NAMES.filter((n) => !process.env[n]);
  const insecure = process.env.E2E_INSECURE_COOKIES === '1';

  const checks: LiveCheck[] = [
    {
      id: 'env',
      title: 'Env vars are set on this site',
      detail: missingEnv.length === 0 && !insecure ? 'All six are set, and the test-only cookie flag is off.' : `${[...missingEnv, ...(insecure ? ['E2E_INSECURE_COOKIES must be unset'] : [])].join(', ')}. Fix in Vercel, then redeploy.`,
      status: missingEnv.length === 0 && !insecure ? 'ok' : 'todo',
    },
    {
      id: 'seed',
      title: 'The database matches content',
      detail: missing + missingGuests === 0 ? 'Every stop, challenge and guest in content/ is in the database.' : `${plural(missing, 'stop or challenge')} and ${plural(missingGuests, 'guest')} from content/ are missing. Run npm run seed.`,
      status: missing + missingGuests === 0 ? 'ok' : 'todo',
    },
    {
      id: 'crawl-hidden',
      title: 'Crawl is Hidden',
      detail: teamsRevealed === true ? 'Teams are revealed to guests now. Set the Crawl switch to Hidden.' : 'Guests see the teaser only.',
      status: teamsRevealed === true ? 'todo' : 'ok',
      href: '/admin/crawl',
    },
    {
      id: 'crawl-clean',
      title: 'No test awards or revealed stops',
      detail: live === 0 && revealedStops === 0 && final !== true ? 'The crawl is at zero.' : `${plural(live, 'live award')}, ${plural(revealedStops, 'revealed stop')}${final === true ? ', and it is Locked' : ''}. Use Full reset on Crawl admin, under More.`,
      status: live === 0 && revealedStops === 0 && final !== true ? 'ok' : 'todo',
      href: '/admin/crawl',
    },
    {
      id: 'bingo-hidden',
      title: 'Bingo is Hidden',
      detail: parseBingoMode(bingo) === 'hidden' ? 'The tab shows "Soon".' : `Bingo is ${parseBingoMode(bingo)}. Set it to Hidden until dinner.`,
      status: parseBingoMode(bingo) === 'hidden' ? 'ok' : 'todo',
      href: '/admin/bingo',
    },
    {
      id: 'bingo-clean',
      title: 'No test bingo cards',
      detail: cards === 0 ? 'No cards yet.' : `${plural(cards, 'card')} exist. Use Clear all bingo on Bingo admin.`,
      status: cards === 0 ? 'ok' : 'todo',
      href: '/admin/bingo',
    },
    {
      id: 'photos-hidden',
      title: 'Photos is Hidden until Friday 6:00 PM',
      detail: parseUploadMode(uploads) === 'hidden' ? 'Guests see "Photos open when the weekend starts."' : `Uploads are ${parseUploadMode(uploads)}. Set Hidden for now.`,
      status: parseUploadMode(uploads) === 'hidden' ? 'ok' : 'todo',
      href: '/admin/photos',
    },
    {
      id: 'photos-clean',
      title: 'No test photos',
      detail: photos === 0 ? 'The gallery is empty.' : `${plural(photos, 'photo')} in the gallery. Use Delete all photos on Photos admin.`,
      status: photos === 0 ? 'ok' : 'todo',
      href: '/admin/photos',
    },
    {
      id: 'blocked',
      title: 'No guest is blocked from uploading',
      detail: blocked === 0 ? 'Nobody is blocked.' : `${plural(blocked, 'guest')} blocked. Allow them on Photos admin.`,
      status: blocked === 0 ? 'ok' : 'todo',
      href: '/admin/photos',
    },
    {
      id: 'plan-auto',
      title: 'Plan view is on Auto',
      detail: view === undefined || view === 'auto' ? 'Plan goes live on its own when the weekend starts.' : `Plan is forced to ${view === 'live' ? 'Live' : 'Itinerary'}. Set it to Auto so the live view opens by itself.`,
      status: view === undefined || view === 'auto' ? 'ok' : 'todo',
      href: '/admin/plan',
    },
    {
      id: 'surprise-on',
      title: "Zach's surprise is On",
      detail: surprise === false ? 'Zach sees the real plan. Turn it On on Plan admin.' : 'Zach sees vague titles until the weekend.',
      status: surprise === false ? 'todo' : 'ok',
      href: '/admin/plan',
    },
    {
      id: 'edits',
      title: 'No leftover itinerary edits',
      detail: edited === 0 ? 'Plan shows content/ as written.' : `${plural(edited, 'event')} edited on Plan admin. Keep them only if you meant to, or tap Reset there.`,
      status: edited === 0 ? 'ok' : 'todo',
      href: '/admin/plan',
    },
    {
      id: 'teams',
      title: 'Every guest is on a team',
      detail: noTeam.length === 0 ? 'Everyone has a team.' : `No team: ${noTeam.join(', ')}. Fine if they skip the crawl. Fix on Crawl admin, Teams.`,
      status: noTeam.length === 0 ? 'ok' : 'info',
      href: '/admin/crawl',
    },
    {
      id: 'joined',
      title: 'Guests who have set a PIN',
      detail: `${joined} of ${players.length}. See who is missing on Guest PINs.`,
      status: 'info',
      href: '/admin/pins',
    },
  ];

  return { checks, ticks: parseTicks(ticksRaw) };
}
