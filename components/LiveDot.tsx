'use client';

import { showsLive } from '@/lib/itinerary';
import { usePlanView } from '@/lib/plan-view-store';

// A small pulsing red dot on the Plan tab while Plan shows the live view. It follows the same
// switch as Plan, so the two never disagree.
export function LiveDot() {
  if (!showsLive(usePlanView())) return null;
  return (
    <span
      aria-hidden="true"
      data-testid="live-dot"
      className="absolute -top-0.5 -right-1 size-2.5 animate-blink rounded-full bg-live shadow-[0_0_0_2px_var(--color-bar),0_0_8px_var(--color-live)]"
    />
  );
}
