import type { NextRequest } from 'next/server';
import { currentGuest } from '@/lib/auth';
import { surpriseOf } from '@/lib/groom';
import { buildCalendar, pickCards } from '@/lib/ics';
import { loadItinerary } from '@/lib/itinerary-edits';

// Each guest picks the events they attend (see pickCards).
// The times include the organizer's edits from Plan admin.
export async function GET(request: NextRequest) {
  // A calendar file names the events, so Zach gets none before the weekend ends.
  if (await surpriseOf(await currentGuest())) return new Response('Not yet.', { status: 403 });
  const { cards, lastUpdated } = await loadItinerary();
  const chosen = pickCards(cards, request.nextUrl.searchParams.get('events'));
  return new Response(buildCalendar(chosen, lastUpdated), {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="zach-attack.ics"',
    },
  });
}
