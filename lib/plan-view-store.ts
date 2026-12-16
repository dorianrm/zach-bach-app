'use client';

import { useSyncExternalStore } from 'react';
import { cards } from '@/content/itinerary';
import { weekendWindow, type PlanView } from './itinerary';

export type LiveWindow = { startMs: number; endMs: number };

// The organizer's Plan view and the live window, shared by the header, the content and the
// live dot. They start as 'before' and the content's times, and take the saved values (with the
// organizer's itinerary edits) once the server sends them (PlanViewSync).
let current: PlanView = 'before';
let currentWindow: LiveWindow = weekendWindow(cards);
const listeners = new Set<() => void>();

export function setPlanView(view: PlanView, window: LiveWindow) {
  const sameWindow = window.startMs === currentWindow.startMs && window.endMs === currentWindow.endMs;
  if (view === current && sameWindow) return;
  current = view;
  // A new object only when the times change, so the snapshot stays stable.
  if (!sameWindow) currentWindow = window;
  listeners.forEach((l) => l());
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

export function usePlanView(): PlanView {
  return useSyncExternalStore(subscribe, () => current, () => 'before');
}

const serverWindow = currentWindow;

export function useLiveWindow(): LiveWindow {
  return useSyncExternalStore(subscribe, () => currentWindow, () => serverWindow);
}
