import { connection } from 'next/server';
import { loadItinerary } from '@/lib/itinerary-edits';
import { weekendWindow } from '@/lib/itinerary';
import { planView } from '@/lib/plan-view';
import { PlanViewSync } from './PlanViewSync';

// Reads the organizer's Plan view switch and itinerary edits per request and hands them to the
// page: Plan's content and header, and the live dot on the Plan tab. Render it inside <Suspense>.
export async function PlanViewLoader() {
  await connection();
  const [view, { cards }] = await Promise.all([planView(), loadItinerary()]);
  return <PlanViewSync view={view} {...weekendWindow(cards)} />;
}
