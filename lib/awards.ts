// Rules for Dorian's award buttons (T4). Pure, so they are unit tested.

export type AwardSource = 'bonus' | 'challenge' | 'placement' | 'bingo' | 'blackout';

// The +/- points chips on /admin/crawl. The server accepts any whole number from 1 to MAX_BONUS,
// added or taken away.
export const BONUS_CHIPS = [1, 2, 3, 5];
const MAX_BONUS = 10;
const MAX_NOTE = 60;

export type Bonus = { teamId: string; points: number; note: string | null };

// Checks the +/- points form. A blank note is stored as null and shows as "Bonus". Taking
// points away stores them as negative and needs a reason, so the team's history says why.
export function parseBonus(teamId: unknown, points: unknown, note: unknown, direction: unknown = 'add'): Bonus | { error: string } {
  if (typeof teamId !== 'string' || teamId === '') return { error: 'Pick a team.' };
  const n = Number(points);
  if (!Number.isInteger(n) || n < 1 || n > MAX_BONUS) return { error: `Points must be 1 to ${MAX_BONUS}.` };
  const text = typeof note === 'string' ? note.trim() : '';
  if (text.length > MAX_NOTE) return { error: `Keep the note under ${MAX_NOTE} characters.` };
  const take = direction === 'take';
  if (take && text === '') return { error: 'Say why you take points away.' };
  return { teamId, points: take ? -n : n, note: text === '' ? null : text };
}

const SOURCE_LABELS: Record<AwardSource, string> = {
  bonus: 'Bonus',
  challenge: 'Challenge',
  placement: 'Placement',
  bingo: 'Bingo',
  blackout: 'Blackout',
};

// What a history line and a toast call an award: its note, else its kind.
export function awardLabel(row: { source: AwardSource; note: string | null }): string {
  return row.note ?? SOURCE_LABELS[row.source];
}

// "+2 Red Team: groom's choice"
export function awardText(points: number, teamName: string, label: string): string {
  return `${points >= 0 ? '+' : ''}${points} ${teamName}: ${label}`;
}


// How many members did a 'per_member' challenge: a whole number from 1 to the cap. The
// database checks the team's running total against the cap again, under a lock.
export function parseCount(count: unknown, max: number): number | { error: string } {
  const n = Number(count);
  if (!Number.isInteger(n) || n < 1 || n > max) return { error: `Pick 1 to ${max} members.` };
  return n;
}

// Head-to-head result (T5): 1st and 2nd are needed, 3rd only when a third team played.
// Returns team ids in finishing order, all different.
export function parsePlacement(places: unknown[]): string[] | { error: string } {
  const [first, second, third] = places.map((p) => (typeof p === 'string' ? p : ''));
  if (!first || !second) return { error: 'Pick 1st and 2nd.' };
  const order = third ? [first, second, third] : [first, second];
  if (new Set(order).size !== order.length) return { error: 'A team can only place once.' };
  return order;
}

// Final (T5) needs one clear winner. Standings are sorted, highest total first.
// Returns the tied teams when the top two totals match, else null.
export function topTie<T extends { name: string; total: number }>(standings: T[]): T[] | null {
  if (standings.length < 2 || standings[0].total !== standings[1].total) return null;
  return standings.filter((s) => s.total === standings[0].total);
}
