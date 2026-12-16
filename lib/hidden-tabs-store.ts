'use client';

import { useSyncExternalStore } from 'react';
import type { Tab } from '@/components/TabBar';

// The tabs hidden from this guest (Zach's surprise), remembered on this phone. The tab bar's
// fallback shows before the server says who is signed in. Without this memory it would flash
// every tab on each page change. layout.tsx reads the same key before the first paint, for a
// reload. Only the very first load on a phone shows them once.
const KEY = 'hidden-tabs';
const NONE: Tab[] = [];
let current: Tab[] | null = null;
const listeners = new Set<() => void>();

function read(): Tab[] {
  if (current) return current;
  try {
    const stored = localStorage.getItem(KEY);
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
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Private mode: the memory lasts until the page reloads.
  }
  document.documentElement.dataset.hiddenTabs = current.join(' ');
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
