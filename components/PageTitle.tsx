import type { ReactNode } from 'react';
import type { OrganizerPage } from '@/lib/organizer';
import { AdminLink } from './AdminLink';

// The title at the top of every tab but Plan (Plan has the full header): a yellow line over the
// big name, with the organizer's gear beside it. `aside` sits at the right of the yellow line,
// e.g. the crawl's stop count. One line for the name, so "Bar crawl" fits a 375-point phone.
export function PageTitle({
  eyebrow,
  title,
  aside,
  admin,
}: {
  eyebrow: ReactNode;
  title: string;
  aside?: ReactNode;
  admin?: OrganizerPage;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-highlight">{eyebrow}</p>
        {aside}
      </div>
      <div className="flex items-center gap-1.5">
        <h2 className="whitespace-nowrap text-[52px] leading-[0.9] font-black font-stretch-condensed uppercase">{title}</h2>
        <AdminLink page={admin} />
      </div>
    </div>
  );
}
