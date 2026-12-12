import { db } from '@/lib/db';

export type JoinOption = { id: string; name: string; hasPin: boolean };

// The names the join grid shows. /join and the signed-out Me tab both use it.
// Only whether a PIN exists reaches the browser, never the PIN itself. The organizer
// always has one (the admin PIN), and nothing else marks that name in the browser.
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
    .map((g) => ({ id: g.id as string, name: g.name as string, hasPin: g.is_admin || g.pin_enc !== null }))
    .filter((g) => !signedIn || g.hasPin);
}
