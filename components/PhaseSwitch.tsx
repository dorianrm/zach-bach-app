'use client';

import type { ReactNode } from 'react';
import { useNow } from '@/lib/now';

type Props = { startMs: number; endMs: number; before: ReactNode; during: ReactNode };

// Shows `during` while the weekend is live, else `before` (also after it ends).
// The server does not know the phone's clock, so it renders `before`. During the weekend the
// page switches to `during` as soon as the page script runs.
export function PhaseSwitch({ startMs, endMs, before, during }: Props) {
  const now = useNow();
  const live = now !== null && now >= startMs && now < endMs;
  return live ? during : before;
}
