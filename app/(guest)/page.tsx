import { Suspense } from 'react';
import { connection } from 'next/server';
import { CalendarPicker, type CalendarEvent } from '@/components/CalendarPicker';
import { Countdown } from '@/components/Countdown';
import { Itinerary } from '@/components/Itinerary';
import { LiveNow } from '@/components/LiveNow';
import { PageShell } from '@/components/PageShell';
import { PhaseSwitch } from '@/components/PhaseSwitch';
import { TonightTiles } from '@/components/TonightTiles';
import { cards as contentCards, type Card } from '@/content/itinerary';
import { currentGuest } from '@/lib/auth';
import { bingoMode } from '@/lib/bingo-card';
import { googleCalendarUrl } from '@/lib/ics';
import { loadItinerary } from '@/lib/itinerary-edits';
import { adminPageFor } from '@/lib/organizer';
import { loadTonight } from '@/lib/tonight';
import { formatClock, formatStamp } from '@/lib/time';

// TBD cards have no time yet, so they cannot go in a calendar.
function calendarEvents(cards: Card[]): CalendarEvent[] {
  return cards.flatMap((card) => {
    const googleUrl = googleCalendarUrl(card);
    if (!card.start || !googleUrl) return [];
    const { clock, period } = formatClock(card.start);
    const day = card.day === 'fri' ? 'Fri' : 'Sat';
    return [{ tag: card.tag, title: card.title, when: `${day} ${clock} ${period}`, googleUrl }];
  });
}

// The times come from content/itinerary.ts with the organizer's edits on top, so the content
// and the calendar button read the database. The countdown and the header follow the live
// window from PageShell's loader.
export default function PlanPage() {
  return (
    <PageShell
      active="plan"
      header="full"
      headerNote={<Countdown />}
      headerAside={
        // Same button with the content's times until the edits arrive, so the header never jumps.
        <Suspense fallback={<CalendarPicker events={calendarEvents(contentCards)} variant="primary" />}>
          <PlanCalendar />
        </Suspense>
      }
      compactWhenLive
    >
      <Suspense fallback={<p className="text-[15px] text-muted">Loading…</p>}>
        <PlanContent />
      </Suspense>
    </PageShell>
  );
}

async function PlanCalendar() {
  const { cards } = await loadItinerary();
  return <CalendarPicker events={calendarEvents(cards)} variant="primary" />;
}

async function PlanContent() {
  // The guest read is shared with the live tiles below (React cache).
  const [{ cards, lastUpdated }, bingo, me] = await Promise.all([loadItinerary(), bingoMode(), currentGuest()]);
  const admin = adminPageFor('plan', me?.isAdmin ?? false);
  // Before (and after) the weekend: the full itinerary. During it: the live view.
  return (
    <PhaseSwitch
      before={
        <>
          <Itinerary cards={cards} admin={admin} />
          <p className="text-center font-mono text-[11px] text-muted">Updated {formatStamp(lastUpdated)}</p>
        </>
      }
      during={
        <LiveNow
          cards={cards}
          bingoHidden={bingo === 'hidden'}
          admin={admin}
          tiles={
            <Suspense fallback={null}>
              <Tiles />
            </Suspense>
          }
        />
      }
    />
  );
}

// The guest's live tiles. Shown only while the weekend is live, by the phone's clock.
async function Tiles() {
  await connection();
  const me = await currentGuest();
  return <TonightTiles tonight={me ? await loadTonight(me) : null} />;
}
