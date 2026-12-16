'use client';

import { useSyncExternalStore } from 'react';
import type { Tab } from '@/components/TabBar';

// The tabs hidden from this guest (Zach's surprise), remembered for the browser tab. The tab
// bar's fallback shows before the server says who is signed in. Without this memory it would
// flash every tab on each page change. The first load of a session still shows them once.
const KEY = 'hidden-tabs';
const NONE: Tab[] = [];
let current: Tab[] | null = null;
const listeners = new Set<() => void>();

function read(): Tab[] {
  if (current) return current;
  try {
    const stored = sessionStorage.getItem(KEY);
    current = stored ? (JSON.parse(stored) as Tab[]) : NONE;
  } catch {
    current = NONE;
  }
  return current;
}

export function setHiddenTabs(hide: Tab[]) {
  if (hide.join() === read().join()) return;
  current = hide.length ? hide : NONE;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Private mode: the memory lasts until the page reloads.
  }
  listeners.forEach((l) => l());
}

export function useHiddenTabs(): Tab[] {
  return useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    read,
    () => NONE,
  );
}
