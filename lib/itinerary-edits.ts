import 'server-only';
import { connection } from 'next/server';
import { cache } from 'react';
import { cards as contentCards, lastUpdated as contentUpdated } from '@/content/itinerary';
import { db } from './db';
import { setting } from './settings';
import { applyEdits, itineraryUpdated, parseEdits, type ItineraryEdits } from './itinerary';

// The itinerary guests see: content/itinerary.ts with the organizer's edits from Plan admin
// (settings.itinerary_edits) on top. Cached per request, so the page and the tab bar share
// one read, the same read as every other setting (lib/settings.ts).
export const loadItinerary = cache(async () => {
  await connection();
  const edits = parseEdits(await setting('itinerary_edits'));
  return { edits, cards: applyEdits(contentCards, edits), lastUpdated: itineraryUpdated(contentUpdated, edits) };
});

// The stored edits, read fresh. Plan admin's save reads them right before it writes.
export async function readEdits(): Promise<ItineraryEdits> {
  const { data, error } = await db().from('settings').select('value').eq('key', 'itinerary_edits').maybeSingle();
  if (error) throw error;
  return parseEdits(data?.value);
}
