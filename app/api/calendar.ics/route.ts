import type { NextRequest } from 'next/server';
import { buildCalendar, pickCards } from '@/lib/ics';
import { loadItinerary } from '@/lib/itinerary-edits';

// Each guest picks the events they attend (see pickCards).
// The times include the organizer's edits from Plan admin.
export async function GET(request: NextRequest) {
  const { cards, lastUpdated } = await loadItinerary();
  const chosen = pickCards(cards, request.nextUrl.searchParams.get('events'));
  return new Response(buildCalendar(chosen, lastUpdated), {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="zach-attack.ics"',
    },
  });
}
