'use client';

import { useSyncExternalStore } from 'react';

const MINUTE = 60_000;

function subscribe(onChange: () => void) {
  const id = setInterval(onChange, 15_000);
  document.addEventListener('visibilitychange', onChange);
  return () => {
    clearInterval(id);
    document.removeEventListener('visibilitychange', onChange);
  };
}

// Rounded to the minute so the snapshot stays stable between ticks.
const getNow = () => Math.floor(Date.now() / MINUTE) * MINUTE;
// The server cannot know the phone's clock, so it renders as if there is no time yet.
const getServerNow = () => null;

// The phone's clock, to the minute. Null during server rendering.
export function useNow(): number | null {
  return useSyncExternalStore(subscribe, getNow, getServerNow);
}
