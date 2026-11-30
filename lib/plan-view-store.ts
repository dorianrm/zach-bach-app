'use client';

import { useSyncExternalStore } from 'react';
import type { PlanView } from './itinerary';

// The organizer's Plan view, shared by the header and the content. It starts as 'auto' and
// takes the saved value once the server sends it (PlanViewSync).
let current: PlanView = 'auto';
const listeners = new Set<() => void>();

export function setPlanView(view: PlanView) {
  if (view === current) return;
  current = view;
  listeners.forEach((l) => l());
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

export function usePlanView(): PlanView {
  return useSyncExternalStore(subscribe, () => current, () => 'auto');
}
