'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { claimPinTry, lockedMessage, pinKey, requireGuest, sessionSecret } from '@/lib/auth';
import { db } from '@/lib/db';
import { encryptPin, guestPinMatches, isGuestPin, pinFingerprint } from '@/lib/pin';
import { cookieOptions, SESSION_COOKIE, SESSION_TTL, signSession } from '@/lib/session';

export type ChangePinState = { error?: string; done?: boolean };

// Clears only the session. The event cookie stays, so the phone lands on the name grid.
export async function signOut(): Promise<void> {
  (await cookies()).delete({ name: SESSION_COOKIE, path: '/' });
  redirect('/more');
}

// A guest picks a new PIN after typing the current one. Wrong tries count toward the same
// 5-try lock as /join, so a borrowed phone cannot guess it. The new PIN signs out the
// guest's other phones (new fingerprint). This phone gets a fresh session.
export async function changePin(_prev: ChangePinState, form: FormData): Promise<ChangePinState> {
  const guest = await requireGuest('/more/pin');
  // The admin PIN is a hash in Vercel env, so it cannot change here.
  if (guest.isAdmin) return { error: 'The admin PIN changes in Vercel, not here.' };

  const current = String(form.get('current') ?? '');
  const pin = String(form.get('pin') ?? '');
  if (!isGuestPin(pin)) return { error: 'Your new PIN is 4 digits.' };
  if (pin !== String(form.get('confirm') ?? '')) return { error: 'The two new PINs do not match.' };

  const { data: row, error } = await db()
    .from('guests')
    .select('pin_enc, locked_until')
    .eq('id', guest.id)
    .single();
  if (error) throw error;
  const locked = lockedMessage(row.locked_until);
  if (locked) return { error: locked };
  const tried = await claimPinTry('claim_pin_try', guest.id);
  if (tried.refused) return { error: tried.refused };
  if (!isGuestPin(current) || !guestPinMatches(row.pin_enc, current, pinKey())) {
    return { error: tried.lock ?? 'Wrong current PIN.' };
  }

  // Only if the PIN is still the one just checked, so a reset at the same moment wins.
  const stored = encryptPin(pin, pinKey());
  const { data: changed, error: updateError } = await db()
    .from('guests')
    .update({ pin_enc: stored, failed_attempts: 0, locked_until: null })
    .eq('id', guest.id)
    .eq('pin_enc', row.pin_enc)
    .select('id');
  if (updateError) throw updateError;
  if (!changed?.length) return { error: 'Your PIN was just reset. Sign in again.' };

  const token = await signSession({ guestId: guest.id, pinVersion: pinFingerprint(stored), adminUntil: null }, sessionSecret());
  (await cookies()).set(SESSION_COOKIE, token, cookieOptions(SESSION_TTL));
  return { done: true };
}
