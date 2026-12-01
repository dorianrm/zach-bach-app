'use client';

import type { ReactNode } from 'react';
import { showsLive } from '@/lib/itinerary';
import { useNow } from '@/lib/now';
import { useLiveWindow, usePlanView } from '@/lib/plan-view-store';

type Props = { before: ReactNode; during: ReactNode };

// Shows `during` while Plan is live, else `before`. Live follows the organizer's Plan view
// switch: on Auto, from the first start to the last end. The server does not know the
// phone's clock, so on Auto it renders `before` and switches once the page script runs.
export function PhaseSwitch({ before, during }: Props) {
  const now = useNow();
  const view = usePlanView();
  const window = useLiveWindow();
  return showsLive(view, now, window) ? during : before;
}
