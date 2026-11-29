import { Suspense } from 'react';
import { connection } from 'next/server';
import { CalendarPicker, type CalendarEvent } from '@/components/CalendarPicker';
import { Countdown } from '@/components/Countdown';
import { Itinerary } from '@/components/Itinerary';
import { PageShell } from '@/components/PageShell';
import { cards, lastUpdated } from '@/content/itinerary';
import { teamsRevealed } from '@/lib/crawl';
import { googleCalendarUrl } from '@/lib/ics';
import { formatClock, formatStamp, pacificToUtc } from '@/lib/time';

// The countdown runs to the first timed card.
const startMs = Math.min(...cards.flatMap((card) => (card.start ? [pacificToUtc(card.start)] : [])));

// TBD cards have no time yet, so they cannot go in a calendar.
const calendarEvents: CalendarEvent[] = cards.flatMap((card) => {
  const googleUrl = googleCalendarUrl(card);
  if (!card.start || !googleUrl) return [];
  const { clock, period } = formatClock(card.start);
  const day = card.day === 'fri' ? 'Fri' : 'Sat';
  return [{ tag: card.tag, title: card.title, when: `${day} ${clock} ${period}`, googleUrl }];
});

export default function PlanPage() {
  return (
    <PageShell
      active="plan"
      header="full"
      headerNote={<Countdown startMs={startMs} />}
      headerAside={<CalendarPicker events={calendarEvents} variant="primary" />}
    >
      <Suspense fallback={null}>
        <SquadsTeaser />
      </Suspense>
      <Itinerary cards={cards} />
      <p className="text-center font-mono text-[11px] text-muted">Updated {formatStamp(lastUpdated)}</p>
    </PageShell>
  );
}

// Until Dorian reveals the squads, a nudge toward the Crawl tab. Gone after the reveal.
async function SquadsTeaser() {
  await connection();
  if (await teamsRevealed()) return null;
  return (
    <a
      href="/crawl"
      className="flex items-center gap-3.5 rounded-xl bg-card px-4 py-3.5 text-text no-underline shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-highlight)_35%,transparent)]"
    >
      <span aria-hidden="true" className="flex size-[38px] shrink-0 items-center justify-center rounded-xl bg-highlight/20 text-highlight">
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2}>
          <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
        </svg>
      </span>
      <span className="flex flex-col gap-0.5">
        <span className="text-[15px] font-bold">Squads revealed soon</span>
        <span className="text-[13px] text-muted">Points at every stop of Friday&apos;s bar crawl.</span>
      </span>
    </a>
  );
}
