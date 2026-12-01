'use client';

import { useEffect } from 'react';
import type { PlanView } from '@/lib/itinerary';
import { setPlanView, type LiveWindow } from '@/lib/plan-view-store';

// Hands the saved Plan view and the live window to the page's switches. Renders nothing.
export function PlanViewSync({ view, startMs, endMs }: { view: PlanView } & LiveWindow) {
  useEffect(() => setPlanView(view, { startMs, endMs }), [view, startMs, endMs]);
  return null;
}
