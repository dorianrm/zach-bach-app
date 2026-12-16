'use client';

import type { ReactNode } from 'react';
import { showsLive } from '@/lib/itinerary';
import { usePlanView } from '@/lib/plan-view-store';

type Props = { before: ReactNode; during: ReactNode };

// Shows `during` while Plan is Live, else `before`. Only the organizer's Plan view switch decides.
// The server renders `before` and the saved switch arrives with the page script (PlanViewSync).
export function PhaseSwitch({ before, during }: Props) {
  return showsLive(usePlanView()) ? during : before;
}
