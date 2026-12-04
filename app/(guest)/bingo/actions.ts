'use server';

import { updateTag } from 'next/cache';
import { requireGuest } from '@/lib/auth';
import { hasLine, isMarkable } from '@/lib/bingo';
import { bingoMode } from '@/lib/bingo-card';
import { db } from '@/lib/db';
import { BINGO_TAG } from '@/lib/poll-cache';

export type MarkResult = { marks: boolean[]; line: boolean };

// Marks or unmarks one tile on the guest's own card. Returns the saved marks and whether the
// card has a full line. A line never wins on its own: Dorian checks the card and confirms
// the place on /admin/bingo, so guests can try the card out without taking a place.
export async function setMark(position: number, marked: boolean): Promise<MarkResult> {
  const me = await requireGuest('/bingo');
  if (!isMarkable(position) || typeof marked !== 'boolean') throw new Error('Not a tile on the card.');
  // Only while bingo is open. A card left open from before Dorian hid or locked it cannot keep marking.
  if ((await bingoMode()) !== 'open') throw new Error('Bingo is not open.');
  const { data: marks, error } = await db().rpc('set_bingo_mark', { p_guest: me.id, p_position: position, p_marked: marked });
  if (error) throw error;
  if (!marks) throw new Error('No card yet. Reload the page.');
  // "Who is close" counts this card's marks.
  updateTag(BINGO_TAG);
  return { marks, line: hasLine(marks) };
}
