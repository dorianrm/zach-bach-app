'use server';

import { refresh } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { emptyMarks, hasLine } from '@/lib/bingo';
import { db } from '@/lib/db';

// What the admin page says after a tap, so Dorian sees the result without scrolling.
// `at` makes two identical answers in a row still count as new.
export type AdminResult = { message?: string; at?: number };

const done = (message: string): AdminResult => {
  refresh();
  return { message, at: Date.now() };
};

// The guest's marks, place and name, or null before their first visit.
const guestCard = async (guestId: string) => {
  const { data, error } = await db()
    .from('bingo_cards')
    .select('marks, place, guests (name)')
    .eq('guest_id', guestId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return { marks: data.marks as boolean[], place: data.place as number | null, name: (data.guests as unknown as { name: string }).name };
};

// After Dorian checked the card at the table: gives the next free place and the team's
// head start, and every phone shows it within ~5 s. Places go in the order Dorian confirms.
// The line is checked again here, in case the guest unmarked a tile since the page loaded.
export async function confirmBingoWinner(_prev: AdminResult, form: FormData): Promise<AdminResult> {
  await requireAdmin();
  const guestId = String(form.get('guestId') ?? '');
  const card = await guestCard(guestId);
  if (!card) return done('No card yet.');
  if (card.place) return done(`${card.name} already has ${ordinal(card.place)}.`);
  if (!hasLine(card.marks)) return done(`${card.name} has no line anymore. Nothing given.`);
  const { data: place, error } = await db().rpc('claim_bingo_place', { p_guest: guestId });
  if (error) throw error;
  if (!place) return done('The three places are already taken. Nothing given.');
  return done(`${card.name} is ${ordinal(place)}. Everyone sees it now.`);
}

// A line Dorian does not accept, for example a guest trying the card out. Clears the marks,
// so the guest leaves the waiting list. Does nothing to a guest who already has a place.
export async function rejectBingoLine(_prev: AdminResult, form: FormData): Promise<AdminResult> {
  await requireAdmin();
  const guestId = String(form.get('guestId') ?? '');
  const card = await guestCard(guestId);
  if (!card) return done('No card yet.');
  const cleared = await db()
    .from('bingo_cards')
    .update({ marks: emptyMarks() })
    .eq('guest_id', guestId)
    .is('place', null)
    .select('guest_id');
  if (cleared.error) throw cleared.error;
  if (cleared.data.length === 0) return done(`${card.name} already has a place. Use remove instead.`);
  return done(`Cleared ${card.name}'s card. Not a bingo.`);
}

const ordinal = (place: number) => ['1st', '2nd', '3rd'][place - 1];

// Takes back a wrong win: clears the place, undoes the team's head start, and clears the
// guest's marks (same layout). Without the clear, their next tap would win the place back.
// Other winners keep their places.
export async function removeBingoWinner(_prev: AdminResult, form: FormData): Promise<AdminResult> {
  await requireAdmin();
  const guestId = String(form.get('guestId') ?? '');
  const card = await guestCard(guestId);
  if (!card?.place) return done('Already removed.');

  // Only if the place has not changed since the read, so a double tap undoes one award.
  const cleared = await db()
    .from('bingo_cards')
    .update({ place: null, won_at: null, marks: emptyMarks() })
    .eq('guest_id', guestId)
    .eq('place', card.place)
    .select('guest_id');
  if (cleared.error) throw cleared.error;
  if (cleared.data.length === 0) return done('Already removed.');

  // Each place has one live bingo row, and its points (3, 2, 1) name the place.
  // Undone, never deleted, so the team history stays readable.
  const undone = await db()
    .from('awards')
    .update({ undone_at: new Date().toISOString() })
    .eq('source', 'bingo')
    .eq('points', 4 - card.place)
    .is('undone_at', null);
  if (undone.error) throw undone.error;
  return done(`Removed ${card.name}'s ${ordinal(card.place)}. Points taken back, card cleared.`);
}

// Before the weekend: deletes every card, place and bingo award, for example after checks
// on a Vercel preview (which uses the real database). Cards are shuffled again on the next visit.
export async function clearAllBingo(): Promise<AdminResult> {
  await requireAdmin();
  const cards = await db().from('bingo_cards').delete({ count: 'exact' }).not('guest_id', 'is', null);
  if (cards.error) throw cards.error;
  const awards = await db().from('awards').delete({ count: 'exact' }).eq('source', 'bingo');
  if (awards.error) throw awards.error;
  const n = (count: number | null, word: string) => `${count ?? 0} ${word}${count === 1 ? '' : 's'}`;
  if (!cards.count && !awards.count) return done('Nothing to clear. No one has a card yet.');
  return done(`Cleared ${n(cards.count, 'card')} and ${n(awards.count, 'bingo award')}.`);
}
