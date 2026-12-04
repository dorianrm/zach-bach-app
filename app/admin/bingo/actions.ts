'use server';

import { refresh, updateTag } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { BINGO_MODES, emptyMarks, hasBlackout, hasLine, type BingoMode } from '@/lib/bingo';
import { getOrCreateCard } from '@/lib/bingo-card';
import { crawlFinal, FINAL_ERROR } from '@/lib/crawl';
import { db } from '@/lib/db';
import { BINGO_TAG, CRAWL_TAG } from '@/lib/poll-cache';

// What the admin page says after a tap, so Dorian sees the result without scrolling.
// `at` makes two identical answers in a row still count as new.
export type AdminResult = { message?: string; at?: number };

// Places and the blackout write team points too, so the crawl poll drops its copy as well.
// Once the crawl is final (Locked), the actions that give or take those points are refused,
// like the crawl's own awards, so the winner on the Crawl tab cannot change.
function refreshPolls() {
  refresh();
  updateTag(BINGO_TAG);
  updateTag(CRAWL_TAG);
}

const done = (message: string): AdminResult => {
  refreshPolls();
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
  refreshPolls();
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
  if (await crawlFinal()) return done(FINAL_ERROR);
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
  if (cleared.data.length === 0) return done(`${card.name} already has a place. Use Change place instead.`);
  return done(`Cleared ${card.name}'s card. Not a bingo.`);
}

const ordinal = (place: number) => ['1st', '2nd', '3rd'][place - 1];

// After Dorian checked the full card at the table: gives the one blackout and +3 for the
// guest's team. A line winner can win it too. The card is checked again here, in case the
// guest unmarked a tile since the page loaded.
export async function confirmBlackout(_prev: AdminResult, form: FormData): Promise<AdminResult> {
  await requireAdmin();
  if (await crawlFinal()) return done(FINAL_ERROR);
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
  if (cleared.data.length === 0) return done(`${card.name} already has the blackout. Use Change place instead.`);
  return done(`Cleared ${card.name}'s card. Not a blackout.`);
}

// A bingo player's name, after making sure they have a card (a guest who never opened the
// Bingo tab can still get a place by hand). Null for an unknown guest.
const bingoPlayer = async (guestId: string) => {
  const { data, error } = await db().from('guests').select('name').eq('id', guestId).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  await getOrCreateCard(guestId);
  return data.name as string;
};

// Takes back a wrong place and its head start (undone, never deleted, so the team history stays
// readable). Every holder below moves up one place with their points, in the same step (0011).
// Then clears the guest's marks (same layout): without the clear, their card would wait for a
// check again at once.
async function takePlace(guestId: string, name: string): Promise<string> {
  const { data, error } = await db().rpc('remove_bingo_place', { p_guest: guestId });
  if (error) throw error;
  // Null when the guest holds no place anymore, for example after a double tap.
  if (!data) return `${name}'s place was already removed.`;
  const { place, moved } = data as { place: number; moved: { name: string; place: number }[] };

  const cleared = await db().from('bingo_cards').update(clearedMarks()).eq('guest_id', guestId).is('place', null);
  if (cleared.error) throw cleared.error;
  const up = moved.map((m) => `${m.name} is ${ordinal(m.place)}.`).join(' ');
  return `Removed ${name}'s ${ordinal(place)}. Points taken back, card cleared.${up ? ` ${up}` : ''}`;
}

// Takes back a wrong blackout: clears it, undoes the +3, and clears the guest's marks, so the
// card leaves the waiting list. A line place the guest holds stays. The next full card can win.
async function takeBlackout(guestId: string, name: string): Promise<string> {
  // Only if the blackout is still there, so a double tap undoes one award.
  const cleared = await db()
    .from('bingo_cards')
    .update({ blackout_at: null, ...clearedMarks() })
    .eq('guest_id', guestId)
    .not('blackout_at', 'is', null)
    .select('guest_id');
  if (cleared.error) throw cleared.error;
  if (cleared.data.length === 0) return `${name}'s blackout was already removed.`;

  // One live blackout row at most. Undone, never deleted, so the team history stays readable.
  const undone = await db()
    .from('awards')
    .update({ undone_at: new Date().toISOString() })
    .eq('source', 'blackout')
    .is('undone_at', null);
  if (undone.error) throw undone.error;
  return `Removed ${name}'s blackout. Points taken back, card cleared.`;
}

// Dorian's one control per player: a place (1st to 3rd, or none) and the blackout (on or off),
// with or without a line or a full card (a dead phone, a paper card, a wrong confirm). Only what
// differs from the card changes. A taken place or blackout moves in one step: the holder loses
// it and its points, and keeps their card. A guest moved from another place frees it.
export async function changeBingoPlace(_prev: AdminResult, form: FormData): Promise<AdminResult> {
  await requireAdmin();
  if (await crawlFinal()) return done(FINAL_ERROR);
  const guestId = String(form.get('guestId') ?? '');
  const picked = String(form.get('place') ?? '');
  const place = picked === 'none' ? null : Number(picked);
  if (place !== null && ![1, 2, 3].includes(place)) return done('Pick 1st, 2nd, 3rd or None.');
  const blackout = form.get('blackout') === 'on';
  const name = await bingoPlayer(guestId);
  if (!name) return done('No such guest.');
  const card = await guestCard(guestId);
  if (!card) return done('No card yet.');

  const said: string[] = [];
  if (place !== card.place) {
    if (place === null) said.push(await takePlace(guestId, name));
    else {
      const { data: lost, error } = await db().rpc('assign_bingo_place', { p_guest: guestId, p_place: place });
      if (error) throw error;
      said.push(`${name} is ${ordinal(place)}.${lost ? ` ${lost} lost it.` : ''}`);
    }
  }
  if (blackout !== card.blackout) {
    if (!blackout) said.push(await takeBlackout(guestId, name));
    else {
      const { data: lost, error } = await db().rpc('assign_bingo_blackout', { p_guest: guestId });
      if (error) throw error;
      said.push(`${name} has the blackout.${lost ? ` ${lost} lost it.` : ''}`);
    }
  }
  if (said.length === 0) return done('Nothing changed.');
  return done(`${said.join(' ')} Everyone sees it now.`);
}

// Before the weekend: deletes every card, place, blackout and bingo award, for example after checks
// on a Vercel preview (which uses the real database). Cards are shuffled again on the next visit.
// Hides bingo too, so a test that opened it does not give guests an early start.
export async function clearAllBingo(): Promise<AdminResult> {
  await requireAdmin();
  if (await crawlFinal()) return done(FINAL_ERROR);
  await saveBingoMode('hidden');
  const cards = await db().from('bingo_cards').delete({ count: 'exact' }).not('guest_id', 'is', null);
  if (cards.error) throw cards.error;
  const awards = await db().from('awards').delete({ count: 'exact' }).in('source', ['bingo', 'blackout']);
  if (awards.error) throw awards.error;
  const n = (count: number | null, word: string) => `${count ?? 0} ${word}${count === 1 ? '' : 's'}`;
  if (!cards.count && !awards.count) return done('Nothing to clear. No one has a card yet. Bingo is hidden.');
  return done(`Cleared ${n(cards.count, 'card')} and ${n(awards.count, 'bingo award')}. Bingo is hidden.`);
}
