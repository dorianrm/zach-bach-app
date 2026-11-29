import { Suspense } from 'react';
import { connection } from 'next/server';
import { CalendarPicker, type CalendarEvent } from '@/components/CalendarPicker';
import { Countdown } from '@/components/Countdown';
import { Itinerary } from '@/components/Itinerary';
import { LiveNow } from '@/components/LiveNow';
import { PageShell } from '@/components/PageShell';
import { PhaseSwitch } from '@/components/PhaseSwitch';
import { TonightTiles } from '@/components/TonightTiles';
import { cards, lastUpdated } from '@/content/itinerary';
import { currentGuest } from '@/lib/auth';
import { teamsRevealed } from '@/lib/crawl';
import { googleCalendarUrl } from '@/lib/ics';
import { weekendWindow } from '@/lib/itinerary';
import { loadTonight } from '@/lib/tonight';
import { formatClock, formatStamp } from '@/lib/time';

// From the first card's start to the last card's end. The countdown runs to the start.
const live = weekendWindow(cards);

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
      headerNote={<Countdown startMs={live.startMs} />}
      headerAside={<CalendarPicker events={calendarEvents} variant="primary" />}
      liveWindow={live}
    >
      {/* Before (and after) the weekend: the full itinerary. During it: the live view. */}
      <PhaseSwitch
        {...live}
        before={
          <>
            <Suspense fallback={null}>
              <SquadsTeaser />
            </Suspense>
            <Itinerary cards={cards} />
            <p className="text-center font-mono text-[11px] text-muted">Updated {formatStamp(lastUpdated)}</p>
          </>
        }
        during={
          <LiveNow
            cards={cards}
            tiles={
              <Suspense fallback={null}>
                <Tiles />
              </Suspense>
            }
          />
        }
      />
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

// The guest's live tiles. Shown only while the weekend is live, by the phone's clock.
async function Tiles() {
  await connection();
  const me = await currentGuest();
  return <TonightTiles tonight={me ? await loadTonight(me) : null} />;
}
