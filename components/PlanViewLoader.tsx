import { connection } from 'next/server';
import { planView } from '@/lib/plan-view';
import { PlanViewSync } from './PlanViewSync';

// Reads the organizer's Plan view switch per request and hands it to the page: Plan's
// content and header, and the live dot on the Plan tab. Render it inside <Suspense>.
export async function PlanViewLoader() {
  await connection();
  return <PlanViewSync view={await planView()} />;
}
