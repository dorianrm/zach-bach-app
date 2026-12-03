import 'server-only';
import type { Guest } from './auth';
import { bingoMode } from './bingo-card';
import { bestLine } from './bingo-lines';
import { crawlFinal, loadStandings, teamsRevealed } from './crawl';
import { db } from './db';
import { BUCKET } from './photos';
import { placeOf } from './scores';
import { uploadMode } from './uploads';

// `final`: Crawl is Locked, so the place is the final result. `over`: Bingo is Locked.
export type SquadTile = {
  name: string;
  color: string;
  place: number;
  total: number;
  final: boolean;
  bars: { color: string; pct: number }[];
};
export type BingoTile = { best: number; over: boolean };
export type PhotoTile = { url: string; caption: string | null; by: string; count: number };
// `photosOpen`: false while Photos is Hidden, when the gallery is closed too.
export type Tonight = { squad: SquadTile | null; bingo: BingoTile | null; photo: PhotoTile | null; photosOpen: boolean };

const PHOTO_SECONDS = 60 * 60;

// The live tiles on Plan for one guest. Each part is null when it has nothing to show yet:
// teams not revealed, bingo Hidden, the guest does not play bingo, or no photos. Each tile
// follows its admin switch, like the tab bar's "Soon" badges.
export async function loadTonight(me: Guest): Promise<Tonight> {
  const [squad, bingo, photos] = await Promise.all([loadSquad(me), loadBingo(me), uploadMode()]);
  const photosOpen = photos !== 'hidden';
  return { squad, bingo, photo: photosOpen ? await loadLatestPhoto() : null, photosOpen };
}

async function loadSquad(me: Guest): Promise<SquadTile | null> {
  if (!me.teamId || !(await teamsRevealed())) return null;
  const [list, final] = await Promise.all([loadStandings(), crawlFinal()]);
  const mine = list.find((s) => s.id === me.teamId);
  const place = placeOf(list, me.teamId);
  if (!mine || place === null) return null;
  const top = Math.max(1, ...list.map((s) => s.total));
  return {
    name: mine.name,
    color: mine.color,
    place,
    total: mine.total,
    final,
    bars: list.map((s) => ({ color: s.color, pct: Math.round((s.total / top) * 100) })),
  };
}

// Reads the card only. Plan never creates one: the Bingo tab does that on first visit.
async function loadBingo(me: Guest): Promise<BingoTile | null> {
  if (!me.playsBingo) return null;
  const mode = await bingoMode();
  if (mode === 'hidden') return null;
  const { data, error } = await db().from('bingo_cards').select('marks').eq('guest_id', me.id).maybeSingle();
  if (error) throw error;
  return data ? { best: bestLine(data.marks), over: mode === 'locked' } : null;
}

async function loadLatestPhoto(): Promise<PhotoTile | null> {
  const { data, error, count } = await db()
    .from('photos')
    .select('thumb_path, caption, guests(name)', { count: 'exact' })
    .eq('hidden', false)
    .order('created_at', { ascending: false })
    .limit(1);
  if (error) throw error;
  const latest = data[0];
  if (!latest) return null;
  const signed = await db().storage.from(BUCKET).createSignedUrl(latest.thumb_path, PHOTO_SECONDS);
  if (signed.error) throw signed.error;
  // One guest per photo. The generated type allows an array, so take the first.
  const guest = Array.isArray(latest.guests) ? latest.guests[0] : latest.guests;
  return { url: signed.data.signedUrl, caption: latest.caption, by: guest?.name ?? 'A guest', count: count ?? 1 };
}
