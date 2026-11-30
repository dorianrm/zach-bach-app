import { Suspense } from 'react';
import { connection } from 'next/server';
import { CalendarPicker, type CalendarEvent } from '@/components/CalendarPicker';
import { Countdown } from '@/components/Countdown';
import { Itinerary } from '@/components/Itinerary';
import { LiveNow } from '@/components/LiveNow';
import { PageShell } from '@/components/PageShell';
import { PhaseSwitch } from '@/components/PhaseSwitch';
import { PlanViewSync } from '@/components/PlanViewSync';
import { TonightTiles } from '@/components/TonightTiles';
import { cards, lastUpdated } from '@/content/itinerary';
import { currentGuest } from '@/lib/auth';
import { googleCalendarUrl } from '@/lib/ics';
import { weekendWindow } from '@/lib/itinerary';
import { planView } from '@/lib/plan-view';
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
      <Suspense fallback={null}>
        <PlanViewLoader />
      </Suspense>
      {/* Before (and after) the weekend: the full itinerary. During it: the live view. */}
      <PhaseSwitch
        {...live}
        before={
          <>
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

// The guest's live tiles. Shown only while the weekend is live, by the phone's clock.
async function Tiles() {
  await connection();
  const me = await currentGuest();
  return <TonightTiles tonight={me ? await loadTonight(me) : null} />;
}

// The organizer's Plan view switch, read per request so a change shows on the next load.
async function PlanViewLoader() {
  await connection();
  return <PlanViewSync view={await planView()} />;
}
