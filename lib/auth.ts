import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { db } from './db';
import { parseKey, pinFingerprint } from './pin';
import { EVENT_COOKIE, isAdmin, parseSecret, SESSION_COOKIE, verifyEvent, verifySession, type Session } from './session';

// Env readers. They throw at request time if a value is missing, so a bad deploy fails loudly.
export const sessionSecret = () => parseSecret(process.env.SESSION_SECRET);
export const pinKey = () => parseKey(process.env.PIN_ENCRYPTION_KEY);
export function adminPinHash(): string {
  const hash = process.env.ADMIN_PIN_HASH;
  if (!hash) throw new Error('ADMIN_PIN_HASH must be set');
  return hash;
}
export function eventCode(): string {
  const code = process.env.EVENT_CODE;
  if (!code) throw new Error('EVENT_CODE must be set');
  return code;
}

export async function hasEventCookie(): Promise<boolean> {
  const token = (await cookies()).get(EVENT_COOKIE)?.value;
  return verifyEvent(token, eventCode(), sessionSecret());
}

export async function getSession(): Promise<Session | null> {
  return verifySession((await cookies()).get(SESSION_COOKIE)?.value, sessionSecret());
}

export type Guest = { id: string; name: string; teamId: string | null; isAdmin: boolean; isGroom: boolean };

// The signed-in guest, or null. The session must match the database: the guest still exists
// and still has the PIN they signed in with. An admin reset (or a new PIN) signs them out.
// The organizer signs in with the admin PIN, so a new ADMIN_PIN_HASH signs them out everywhere.
// React cache shares one read per page render. Actions and routes run outside a render: each
// call there reads fresh.
export const currentGuest = cache(async (): Promise<Guest | null> => {
  const session = await getSession();
  if (!session) return null;
  const { data } = await db()
    .from('guests')
    .select('id, name, team_id, is_admin, is_groom, pin_enc')
    .eq('id', session.guestId)
    .maybeSingle();
  if (!data) return null;
  const pin = data.is_admin ? adminPinHash() : data.pin_enc;
  if (!pin || pinFingerprint(pin) !== session.pinVersion) return null;
  return { id: data.id, name: data.name, teamId: data.team_id, isAdmin: data.is_admin, isGroom: data.is_groom };
});

// Starts the guest read now, for a part of the page that renders later (a nested Suspense
// boundary) and would otherwise start it only then. Its own call gets the same read.
export function preloadGuest(): void {
  currentGuest().catch(() => {}); // The later call gets the same error and handles it.
}

// For server actions and pages that need a guest. Sends anyone else to /join.
export async function requireGuest(next = '/'): Promise<Guest> {
  const guest = await currentGuest();
  if (guest) return guest;
  redirect(`/join?next=${encodeURIComponent(next)}`);
}

// Only same-site paths, so /join?next= cannot send a guest to another site. Parsed the way a
// browser reads it: it drops tabs and newlines and takes `\` as `/`, so `/\t/evil.example` is
// `//evil.example`, another site. A value that is not a valid URL (`//%`, `//[`) throws, so it
// goes to `/` too.
export function safeNext(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/')) return '/';
  try {
    const url = new URL(value, 'http://same.site');
    return url.origin === 'http://same.site' ? url.pathname + url.search + url.hash : '/';
  } catch {
    return '/';
  }
}

// For admin pages and actions. Needs both: the guest row has is_admin, and the session
// is inside the 12-hour window opened by the admin PIN. Anyone else goes to /admin, which
// asks for the PIN and then returns to `next`.
export async function requireAdmin(next?: string): Promise<Guest> {
  if (isAdmin(await getSession())) {
    const guest = await currentGuest();
    if (guest?.isAdmin) return guest;
  }
  redirect(next ? `/admin?next=${encodeURIComponent(next)}` : '/admin');
}

// One PIN try, counted before the PIN is checked, so parallel tries cannot skip the lock
// (migration 0014). claim_pin_try: guest PINs, 5 tries (10 for the organizer at /join).
// claim_admin_try: the /admin re-prompt, 10 tries. The try that reaches the limit locks the
// name for 10 minutes and still goes ahead.
// - refused: the name is locked. Show this message and do not check the PIN.
// - lock: show this message if the PIN is wrong (this try locked the name), else null.
// A right PIN must then clear the count and the lock.
export type PinTry = { refused: string | null; lock: string | null };

export async function claimPinTry(fn: 'claim_pin_try' | 'claim_admin_try', guestId: string): Promise<PinTry> {
  const { data, error } = await db().rpc(fn, { p_guest: guestId }).single<{ allowed: boolean; lock_until: string | null }>();
  if (error) throw error;
  const lock = lockedMessage(data.lock_until);
  return data.allowed ? { refused: null, lock } : { refused: lock ?? 'Too many wrong tries. Ask Dorian.', lock };
}

// Must match the interval in claim_pin_try() and claim_admin_try() (migration 0014).
const LOCK_MINUTES = 10;

// Shared by guest and admin PIN checks. Null once the lock has passed.
// The database sets locked_until with its own clock. Capping at LOCK_MINUTES hides a few
// seconds of clock difference with this server, which would otherwise show "11 minutes".
export function lockedMessage(until: string | null): string | null {
  const ms = until ? new Date(until).getTime() - Date.now() : 0;
  if (ms <= 0) return null;
  const minutes = Math.min(Math.ceil(ms / 60_000), LOCK_MINUTES);
  return `Too many wrong tries. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}, or ask Dorian.`;
}
