import { db } from '@/lib/db';

// `pinLength`: how many digits the PIN box takes. 4 for a guest, 6 for the organizer.
export type JoinOption = { id: string; name: string; hasPin: boolean; pinLength: 4 | 6 };

// The names the join grid shows. /join and the signed-out Me tab both use it.
// Only whether a PIN exists and how long it is reach the browser, never the PIN itself. The
// organizer always has one (the admin PIN), and only its 6-digit box marks that name.
// A signed-in phone sees only names that have a PIN, since it cannot claim a new one.
// The groom comes last, so JoinForm can center him when he is alone on the last row
// (false sorts before true).
export async function joinOptions(signedIn: boolean): Promise<JoinOption[]> {
  const { data, error } = await db()
    .from('guests')
    .select('id, name, pin_enc, is_admin')
    .order('is_groom')
    .order('name');
  if (error) throw error;
  return (data ?? [])
    .map((g) => ({ id: g.id as string, name: g.name as string, hasPin: g.is_admin || g.pin_enc !== null, pinLength: g.is_admin ? (6 as const) : (4 as const) }))
    .filter((g) => !signedIn || g.hasPin);
}
