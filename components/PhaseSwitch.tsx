'use client';

import type { ReactNode } from 'react';
import { showsLive } from '@/lib/itinerary';
import { useNow } from '@/lib/now';
import { usePlanView } from '@/lib/plan-view-store';

type Props = { startMs: number; endMs: number; before: ReactNode; during: ReactNode };

// Shows `during` while Plan is live, else `before`. Live follows the organizer's Plan view
// switch: on Auto, from the first start to the last end. The server does not know the
// phone's clock, so on Auto it renders `before` and switches once the page script runs.
export function PhaseSwitch({ startMs, endMs, before, during }: Props) {
  const now = useNow();
  const view = usePlanView();
  return showsLive(view, now, { startMs, endMs }) ? during : before;
}
