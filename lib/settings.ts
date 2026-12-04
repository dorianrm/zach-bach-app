import 'server-only';
import { cache } from 'react';
import { db } from './db';

// Every row of the settings table (Dorian's switches and itinerary edits) in one read.
// React cache keeps it for one page render only, never across requests, so the tab bar, the
// Plan view switch and the page share one read instead of one per key. Server actions and route
// handlers run outside a render: there each call reads fresh. Inside a `use cache` function
// (lib/poll-cache.ts) it is shared within that function only.
const loadSettings = cache(async (): Promise<ReadonlyMap<string, unknown>> => {
  const { data, error } = await db().from('settings').select('key, value');
  if (error) throw error;
  return new Map(data.map((row) => [row.key, row.value]));
});

// The stored value, or undefined when there is no row.
export async function setting(key: string): Promise<unknown> {
  return (await loadSettings()).get(key);
}
