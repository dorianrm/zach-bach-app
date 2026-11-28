'use client';

import { useNow } from '@/lib/now';
import { countdown } from '@/lib/time';

// Time left until the weekend starts, on the header. Gone once it starts.
export function Countdown({ startMs }: { startMs: number }) {
  const now = useNow();
  const text = now === null ? null : countdown(now, startMs);
  if (now !== null && text === null) return null;
  // The server does not know the phone's clock, so it renders an empty line of the same
  // height. The header does not jump when the text appears.
  return (
    <p className="flex h-5 items-center gap-2 font-mono text-xs font-medium uppercase tracking-[0.08em] text-highlight">
      {text && (
        <span className="flex animate-rise items-center gap-2">
          <span aria-hidden="true" className="size-2 animate-blink rounded-full bg-highlight" />
          {text}
        </span>
      )}
    </p>
  );
}
