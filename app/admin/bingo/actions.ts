'use server';

import { refresh } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { BINGO_MODES, emptyMarks, hasBlackout, hasLine, type BingoMode } from '@/lib/bingo';
import { getOrCreateCard } from '@/lib/bingo-card';
import { db } from '@/lib/db';

// What the admin page says after a tap, so Dorian sees the result without scrolling.
// `at` makes two identical answers in a row still count as new.
export type AdminResult = { message?: string; at?: number };

const done = (message: string): AdminResult => {
  refresh();
  return { message, at: Date.now() };
};

async function saveBingoMode(mode: BingoMode): Promise<void> {
  await requireAdmin();
  const { error } = await db().from('settings').upsert({ key: 'bingo_mode', value: mode });
  if (error) throw error;
}

// Hidden, Open or Locked for every guest. Phones pick it up on their next poll. Cards and
// marks stay as they are in every mode.
export async function setBingoMode(form: FormData): Promise<void> {
  const mode = BINGO_MODES.find((m) => m === form.get('mode'));
  if (!mode) return;
  await saveBingoMode(mode);
  refresh();
}

// A cleared card also ends the guest's call, so it leaves the waiting list. 0010 keeps
// line_at and full_at in step with the marks on every tap.
const clearedMarks = () => ({ marks: emptyMarks(), line_at: null, full_at: null });

// The guest's marks, place, blackout and name, or null before their first visit.
const guestCard = async (guestId: string) => {
  const { data, error } = await db()
    .from('bingo_cards')
    .select('marks, place, blackout_at, guests (name)')
    .eq('guest_id', guestId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    marks: data.marks as boolean[],
    place: data.place as number | null,
    blackout: data.blackout_at !== null,
    name: (data.guests as unknown as { name: string }).name,
  };
};

// After Dorian checked the card at the table: gives the lowest free place and the team's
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
    .update(clearedMarks())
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
    .update({ place: null, won_at: null, ...clearedMarks() })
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

// After Dorian spot-checked 3 tiles at the table: gives the one blackout and +3 for the
// guest's team. A line winner can win it too. The card is checked again here, in case the
// guest unmarked a tile since the page loaded.
export async function confirmBlackout(_prev: AdminResult, form: FormData): Promise<AdminResult> {
  await requireAdmin();
  const guestId = String(form.get('guestId') ?? '');
  const card = await guestCard(guestId);
  if (!card) return done('No card yet.');
  if (card.blackout) return done(`${card.name} already has the blackout.`);
  if (!hasBlackout(card.marks)) return done(`${card.name} has no blackout anymore. Nothing given.`);
  const { data: won, error } = await db().rpc('claim_bingo_blackout', { p_guest: guestId });
  if (error) throw error;
  if (!won) return done('Someone already has the blackout. Nothing given.');
  return done(`${card.name} has the blackout. Everyone sees it now.`);
}

// A full card Dorian does not accept. Clears the marks, so the guest leaves the waiting list.
// A line place the guest already holds stays.
export async function rejectBlackout(_prev: AdminResult, form: FormData): Promise<AdminResult> {
  await requireAdmin();
  const guestId = String(form.get('guestId') ?? '');
  const card = await guestCard(guestId);
  if (!card) return done('No card yet.');
  const cleared = await db()
    .from('bingo_cards')
    .update(clearedMarks())
    .eq('guest_id', guestId)
    .is('blackout_at', null)
    .select('guest_id');
  if (cleared.error) throw cleared.error;
  if (cleared.data.length === 0) return done(`${card.name} already has the blackout. Use remove instead.`);
  return done(`Cleared ${card.name}'s card. Not a blackout.`);
}

// Takes back a wrong blackout: clears it, undoes the +3, and clears the guest's marks, so the
// card leaves the waiting list. A line place the guest holds stays. The next full card can win.
export async function removeBlackout(_prev: AdminResult, form: FormData): Promise<AdminResult> {
  await requireAdmin();
  const guestId = String(form.get('guestId') ?? '');
  const card = await guestCard(guestId);
  if (!card?.blackout) return done('Already removed.');

  // Only if the blackout is still there, so a double tap undoes one award.
  const cleared = await db()
    .from('bingo_cards')
    .update({ blackout_at: null, ...clearedMarks() })
    .eq('guest_id', guestId)
    .not('blackout_at', 'is', null)
    .select('guest_id');
  if (cleared.error) throw cleared.error;
  if (cleared.data.length === 0) return done('Already removed.');

  // One live blackout row at most. Undone, never deleted, so the team history stays readable.
  const undone = await db()
    .from('awards')
    .update({ undone_at: new Date().toISOString() })
    .eq('source', 'blackout')
    .is('undone_at', null);
  if (undone.error) throw undone.error;
  return done(`Removed ${card.name}'s blackout. Points taken back, card cleared.`);
}

// A bingo player's name, after making sure they have a card (a guest who never opened the
// Bingo tab can still get a place by hand). Null for an unknown guest or one who does not play.
const bingoPlayer = async (guestId: string) => {
  const { data, error } = await db().from('guests').select('name, plays_bingo').eq('id', guestId).maybeSingle();
  if (error) throw error;
  if (!data?.plays_bingo) return null;
  await getOrCreateCard(guestId);
  return data.name as string;
};

// Dorian gives a place by hand, with or without a line on the card (a dead phone, a paper card).
// If someone holds it, they lose it and their team's head start in the same step, and keep their
// card. A guest moved from another place frees it.
export async function assignBingoPlace(_prev: AdminResult, form: FormData): Promise<AdminResult> {
  await requireAdmin();
  const guestId = String(form.get('guestId') ?? '');
  const place = Number(form.get('place'));
  if (![1, 2, 3].includes(place)) return done('Pick 1st, 2nd or 3rd.');
  const name = await bingoPlayer(guestId);
  if (!name) return done('This guest does not play bingo.');
  const card = await guestCard(guestId);
  if (card?.place === place) return done(`${name} already has ${ordinal(place)}.`);
  const { data: lost, error } = await db().rpc('assign_bingo_place', { p_guest: guestId, p_place: place });
  if (error) throw error;
  return done(`${name} is ${ordinal(place)}.${lost ? ` ${lost} lost it.` : ''} Everyone sees it now.`);
}

// Dorian gives the blackout by hand, with or without a full card. If someone holds it, they
// lose it and its +3 in the same step, and keep their card.
export async function assignBlackout(_prev: AdminResult, form: FormData): Promise<AdminResult> {
  await requireAdmin();
  const guestId = String(form.get('guestId') ?? '');
  const name = await bingoPlayer(guestId);
  if (!name) return done('This guest does not play bingo.');
  const card = await guestCard(guestId);
  if (card?.blackout) return done(`${name} already has the blackout.`);
  const { data: lost, error } = await db().rpc('assign_bingo_blackout', { p_guest: guestId });
  if (error) throw error;
  return done(`${name} has the blackout.${lost ? ` ${lost} lost it.` : ''} Everyone sees it now.`);
}

// Before the weekend: deletes every card, place, blackout and bingo award, for example after checks
// on a Vercel preview (which uses the real database). Cards are shuffled again on the next visit.
// Hides bingo too, so a test that opened it does not give guests an early start.
export async function clearAllBingo(): Promise<AdminResult> {
  await saveBingoMode('hidden');
  const cards = await db().from('bingo_cards').delete({ count: 'exact' }).not('guest_id', 'is', null);
  if (cards.error) throw cards.error;
  const awards = await db().from('awards').delete({ count: 'exact' }).in('source', ['bingo', 'blackout']);
  if (awards.error) throw awards.error;
  const n = (count: number | null, word: string) => `${count ?? 0} ${word}${count === 1 ? '' : 's'}`;
  if (!cards.count && !awards.count) return done('Nothing to clear. No one has a card yet. Bingo is hidden.');
  return done(`Cleared ${n(cards.count, 'card')} and ${n(awards.count, 'bingo award')}. Bingo is hidden.`);
}
