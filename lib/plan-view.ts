import 'server-only';
import { db } from './db';
import { parsePlanView, type PlanView } from './itinerary';

// The Plan view switch lives in settings.plan_view. No row means 'auto'.
export async function planView(): Promise<PlanView> {
  const { data, error } = await db().from('settings').select('value').eq('key', 'plan_view').maybeSingle();
  if (error) throw error;
  return parsePlanView(data?.value);
}
