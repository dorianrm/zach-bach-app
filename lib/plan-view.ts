import 'server-only';
import { setting } from './settings';
import { parsePlanView, type PlanView } from './itinerary';

// The Plan view switch lives in settings.plan_view. No row means 'before' (the itinerary).
export async function planView(): Promise<PlanView> {
  return parsePlanView(await setting('plan_view'));
}
