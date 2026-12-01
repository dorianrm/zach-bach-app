'use client';

import { showsLive } from '@/lib/itinerary';
import { useNow } from '@/lib/now';
import { useLiveWindow, usePlanView } from '@/lib/plan-view-store';

// A small pulsing red dot on the Plan tab while Plan shows the live view. It follows the same
// rule as Plan (the clock on Auto, or the organizer's switch), so the two never disagree.
export function LiveDot() {
  const now = useNow();
  const view = usePlanView();
  const window = useLiveWindow();
  if (!showsLive(view, now, window)) return null;
  return (
    <span
      aria-hidden="true"
      data-testid="live-dot"
      className="absolute -top-0.5 -right-1 size-2.5 animate-blink rounded-full bg-live shadow-[0_0_0_2px_var(--color-bar),0_0_8px_var(--color-live)]"
    />
  );
}
