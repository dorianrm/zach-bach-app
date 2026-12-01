import type { ReactNode } from 'react';

const heading = 'text-[13px] font-semibold uppercase tracking-[0.16em] text-muted';

// The page switch on an admin page: what every guest sees. A darker tray with a border, so it
// never blends into the tools below it.
export function GuestsSee({ children }: { children: ReactNode }) {
  return (
    <section aria-labelledby="guests-see" className="flex flex-col gap-3 rounded-2xl border border-line bg-bar p-4">
      <h3 id="guests-see" className={heading}>
        Guests see
      </h3>
      {children}
    </section>
  );
}

// One group of organizer tools under a small heading, like "Check cards" or "Reset".
export function AdminGroup({ title, children }: { title: string; children: ReactNode }) {
  const id = `group-${title.toLowerCase().replace(/\W+/g, '-')}`;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 pt-2">
      <h3 id={id} className={heading}>
        {title}
      </h3>
      {children}
    </section>
  );
}
