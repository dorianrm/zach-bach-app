'use server';

import { cookies } from 'next/headers';
import { adminPinHash, claimPinTry, currentGuest, hasEventCookie, lockedMessage, pinKey, safeNext, sessionSecret } from '@/lib/auth';
import { db } from '@/lib/db';
import { adminPinMatches, encryptPin, guestPinMatches, isAdminPin, isGuestPin, pinFingerprint } from '@/lib/pin';
import { ADMIN_TTL, cookieOptions, SESSION_COOKIE, SESSION_TTL, signSession } from '@/lib/session';

// done: the page to open next. The form opens it with a full page load (JoinForm.tsx).
export type JoinState = { error?: string; done?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Sets a first PIN or checks an existing one, then signs the guest in for 30 days.
// The organizer enters the 6-digit admin PIN instead, which also opens the 12-hour admin window.
// This is the one action that runs without requireGuest(): it is how a visitor becomes a guest.
export async function joinAsGuest(_prev: JoinState, form: FormData): Promise<JoinState> {
  if (!(await hasEventCookie())) return { error: 'Open the site from the group-chat link first.' };

  const guestId = String(form.get('guestId') ?? '');
  const pin = String(form.get('pin') ?? '');
  const next = safeNext(form.get('next'));
  if (!UUID.test(guestId)) return { error: 'Pick your name first.' };

  const { data: guest, error } = await db()
    .from('guests')
    .select('id, pin_enc, locked_until, is_admin')
    .eq('id', guestId)
    .maybeSingle();
  if (error) throw error;
  if (!guest) return { error: 'That name is not on the list. Ask Dorian.' };
  // Same messages for every name. Only the length of the PIN box marks the organizer (options.ts).
  if (!/^\d{4,6}$/.test(pin)) return { error: 'Wrong PIN.' };

  const locked = lockedMessage(guest.locked_until);
  if (locked) return { error: locked };

  if (guest.is_admin) {
    const tried = await claimPinTry('claim_pin_try', guestId);
    if (tried.refused) return { error: tried.refused };
    const hash = adminPinHash();
    if (!isAdminPin(pin) || !(await adminPinMatches(hash, pin))) return { error: tried.lock ?? 'Wrong PIN.' };
    await clearTries(guestId);
    const adminUntil = Math.floor(Date.now() / 1000) + ADMIN_TTL;
    return signIn(guestId, pinFingerprint(hash), adminUntil, next);
  }

  let stored: string = guest.pin_enc;
  if (guest.pin_enc === null) {
    // A phone signed in as someone cannot claim another name. This stops the easy prank
    // through Switch guest. A private tab gets around it: Reset fixes a taken name.
    if (await currentGuest()) return { error: 'Only a phone that is not signed in can set up a new name.' };
    if (!isGuestPin(pin)) return { error: 'Your PIN is 4 digits.' };
    if (pin !== String(form.get('confirm') ?? '')) return { error: 'The two PINs do not match.' };
    stored = encryptPin(pin, pinKey());
    // Only if still unset, so two people picking the same new name cannot both claim it.
    const { data: claimed, error: setError } = await db()
      .from('guests')
      .update({ pin_enc: stored, failed_attempts: 0, locked_until: null })
      .eq('id', guestId)
      .is('pin_enc', null)
      .select('id');
    if (setError) throw setError;
    if (!claimed?.length) return { error: 'This name just got a PIN. Go back and enter it.' };
  } else {
    const tried = await claimPinTry('claim_pin_try', guestId);
    if (tried.refused) return { error: tried.refused };
    if (!isGuestPin(pin) || !guestPinMatches(guest.pin_enc, pin, pinKey())) return { error: tried.lock ?? 'Wrong PIN.' };
    await clearTries(guestId);
  }

  return signIn(guestId, pinFingerprint(stored), null, next);
}

// A right PIN: the tries counted so far, this one included, and any lock they set are cleared.
async function clearTries(guestId: string): Promise<void> {
  const { error } = await db().from('guests').update({ failed_attempts: 0, locked_until: null }).eq('id', guestId);
  if (error) throw error;
}

// No redirect(): a client navigation keeps the pages seen while signed out, hidden but alive
// (React Activity). A tab tapped then holds the redirect to /join, and replays it on the next
// tap after sign-in. A full page load starts the app fresh as the new guest.
async function signIn(guestId: string, pinVersion: string, adminUntil: number | null, next: string): Promise<JoinState> {
  const token = await signSession({ guestId, pinVersion, adminUntil }, sessionSecret());
  (await cookies()).set(SESSION_COOKIE, token, cookieOptions(SESSION_TTL));
  return { done: next };
}
