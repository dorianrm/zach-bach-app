import 'server-only';
import { db } from './db';
import { setting } from './settings';
import { emptyMarks, hasBlackout, hasLine, parseBingoMode, shuffleTiles, type BingoMode } from './bingo';
import { bestLine } from './bingo-lines';

export type Card = { tileOrder: number[]; marks: boolean[] };

// Dorian's bingo switch (settings.bingo_mode). No row means 'hidden': guests get no card,
// no winners and no "Who is close", so nobody starts early.
export async function bingoMode(): Promise<BingoMode> {
  return parseBingoMode(await setting('bingo_mode'));
}

// The guest's card. Every visit after the first is one read. The first visit shuffles one and
// saves it: `created` says so. If two first visits race (two phones at once), the second insert
// is ignored and both read the same saved card.
export async function cardFor(guestId: string): Promise<{ card: Card; created: boolean }> {
  const read = () => db().from('bingo_cards').select('tile_order, marks').eq('guest_id', guestId);
  const saved = await read().maybeSingle();
  if (saved.error) throw saved.error;
  if (saved.data) return { card: { tileOrder: saved.data.tile_order, marks: saved.data.marks }, created: false };

  const insert = await db()
    .from('bingo_cards')
    .upsert({ guest_id: guestId, tile_order: shuffleTiles(), marks: emptyMarks() }, { onConflict: 'guest_id', ignoreDuplicates: true });
  if (insert.error) throw insert.error;
  const { data, error } = await read().single();
  if (error) throw error;
  return { card: { tileOrder: data.tile_order, marks: data.marks }, created: true };
}

export async function getOrCreateCard(guestId: string): Promise<Card> {
  return (await cardFor(guestId)).card;
}

export type BingoWinner = { place: number; name: string };

// 1st, 2nd and 3rd so far, in order. Names only, so they are safe to show before the team reveal.
export async function loadBingoWinners(): Promise<BingoWinner[]> {
  const { data, error } = await db()
    .from('bingo_cards')
    .select('place, guests (name)')
    .not('place', 'is', null)
    .order('place');
  if (error) throw error;
  // bingo_cards.guest_id points at one guest, so Supabase returns an object. The untyped
  // client cannot know that and guesses an array.
  return data.map((row) => ({ place: row.place, name: (row.guests as unknown as { name: string }).name }));
}

// The guest Dorian confirmed the blackout for, or null. A name only, like the winners.
export async function loadBingoBlackout(): Promise<string | null> {
  const { data, error } = await db().from('bingo_cards').select('guests (name)').not('blackout_at', 'is', null).maybeSingle();
  if (error) throw error;
  return data ? (data.guests as unknown as { name: string }).name : null;
}

export type BoardRow = {
  guestId: string;
  name: string;
  // Zach: his card shows zachTiles.
  isGroom: boolean;
  card: Card | null;
  marked: number | null;
  line: boolean;
  place: number | null;
  // All 24 tiles marked, and whether Dorian confirmed this card's blackout.
  full: boolean;
  blackout: boolean;
  // When the card got its line and its full card (0010). Null when it has none now, and for
  // cards written straight to the database.
  lineAt: string | null;
  fullAt: string | null;
};

// Every player for the organizer: card (null before the first visit), tiles marked, line, place,
// blackout.
// Players with a place come first, in place order, then by name.
export async function loadBingoBoard(): Promise<BoardRow[]> {
  const [guests, cards] = await Promise.all([
    db().from('guests').select('id, name, is_groom').order('name'),
    db().from('bingo_cards').select('guest_id, tile_order, marks, place, blackout_at, line_at, full_at'),
  ]);
  for (const r of [guests, cards]) if (r.error) throw r.error;
  const byGuest = new Map((cards.data ?? []).map((c) => [c.guest_id, c]));
  return (guests.data ?? [])
    .map((g) => {
      const card = byGuest.get(g.id);
      return {
        guestId: g.id,
        name: g.name,
        isGroom: g.is_groom,
        card: card ? { tileOrder: card.tile_order, marks: card.marks } : null,
        // The free center does not count.
        marked: card ? card.marks.filter(Boolean).length - 1 : null,
        line: card ? hasLine(card.marks) : false,
        place: card?.place ?? null,
        full: card ? hasBlackout(card.marks) : false,
        blackout: Boolean(card?.blackout_at),
        lineAt: card?.line_at ?? null,
        fullAt: card?.full_at ?? null,
      };
    })
    .sort((a, b) => (a.place ?? 9) - (b.place ?? 9));
}

export type BingoProgress = { name: string; best: number };

// "Who is close" on the Bingo tab: each player's best line (1 to 5), names only, so it is safe
// to show to every guest. Players who never opened their card are left out.
export async function loadBingoProgress(): Promise<BingoProgress[]> {
  const board = await loadBingoBoard();
  return board.flatMap((p) => (p.card ? [{ name: p.name, best: bestLine(p.card.marks) }] : []));
}
