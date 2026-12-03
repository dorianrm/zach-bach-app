import type { ReactNode } from 'react';

// Small rounded label, such as "Now" or "Final round". `outline` is for a to-do, such as
// "Check line", so it does not read like a prize next to a filled tag.
export function Tag({ children, outline }: { children: ReactNode; outline?: boolean }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border border-highlight px-2 py-[2px] text-[11px] font-semibold uppercase tracking-[0.1em] ${outline ? 'text-highlight' : 'bg-highlight text-on-highlight'}`}
    >
      {children}
    </span>
  );
}
