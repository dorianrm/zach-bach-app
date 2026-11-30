'use client';

import { useEffect } from 'react';
import type { PlanView } from '@/lib/itinerary';
import { setPlanView } from '@/lib/plan-view-store';

// Hands the saved Plan view to the page's switches. Renders nothing.
export function PlanViewSync({ view }: { view: PlanView }) {
  useEffect(() => setPlanView(view), [view]);
  return null;
}
