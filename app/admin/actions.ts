'use server';

import { refresh } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { adminPinHash, claimPinTry, requireAdmin, requireGuest, safeNext, sessionSecret } from '@/lib/auth';
import { db } from '@/lib/db';
import { adminPinMatches, isAdminPin, pinFingerprint } from '@/lib/pin';
import { ADMIN_TTL, cookieOptions, SESSION_COOKIE, SESSION_TTL, signSession } from '@/lib/session';

export type AdminLoginState = { error?: string };

// Re-opens the 12-hour admin window on a phone already signed in as the organizer.
// Wrong tries here use their own counter (10 tries), so wrong tries at /join cannot block it.
export async function adminLogin(_prev: AdminLoginState, form: FormData): Promise<AdminLoginState> {
  const guest = await requireGuest('/admin');
  if (!guest.isAdmin) return { error: 'This is for the organizer only.' };

  const pin = String(form.get('pin') ?? '');
  if (!isAdminPin(pin)) return { error: 'The admin PIN is 6 digits.' };

  const tried = await claimPinTry('claim_admin_try', guest.id);
  if (tried.refused) return { error: tried.refused };
  const hash = adminPinHash();
  if (!(await adminPinMatches(hash, pin))) return { error: tried.lock ?? 'Wrong admin PIN.' };
  const { error } = await db().from('guests').update({ admin_failed_attempts: 0, admin_locked_until: null }).eq('id', guest.id);
  if (error) throw error;

  const adminUntil = Math.floor(Date.now() / 1000) + ADMIN_TTL;
  const token = await signSession({ guestId: guest.id, pinVersion: pinFingerprint(hash), adminUntil }, sessionSecret());
  (await cookies()).set(SESSION_COOKIE, token, cookieOptions(SESSION_TTL));
  // Back to the organizer page that asked (safeNext keeps it on this site).
  redirect(safeNext(form.get('next')));
}

// Clears the PIN and any lock. The guest sets a new PIN on their next /join.
export async function resetPin(form: FormData): Promise<void> {
  await requireAdmin();
  const guestId = String(form.get('guestId') ?? '');
  const { error } = await db()
    .from('guests')
    .update({ pin_enc: null, failed_attempts: 0, locked_until: null })
    .eq('id', guestId);
  if (error) throw error;
  refresh();
}
