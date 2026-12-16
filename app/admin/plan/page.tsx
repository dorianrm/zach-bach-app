import { Suspense } from 'react';
import { PageShell } from '@/components/PageShell';
import { AdminGroup, GuestsSee } from '@/components/AdminGroup';
import { ModeSwitch } from '@/components/ModeSwitch';
import { Tag } from '@/components/Tag';
import { cards as contentCards } from '@/content/itinerary';
import { requireAdmin } from '@/lib/auth';
import { DAY_DATES, timeRange, type PlanView, weekendWindow } from '@/lib/itinerary';
import { loadItinerary } from '@/lib/itinerary-edits';
import { SURPRISE_KEY } from '@/lib/groom';
import { planView } from '@/lib/plan-view';
import { setting } from '@/lib/settings';
import { formatInstant } from '@/lib/time';
import { setPlanView, setSurprise } from './actions';
import { EventEditForm } from './EventEditForm';

const fmt = (ms: number) => formatInstant(new Date(ms).toISOString());

// The Auto line shows the live window with the itinerary edits, so it moves with them.
// Short labels, so the three fit in one row. The line under the switch says the rest.
function choices(window: { startMs: number; endMs: number }): { value: PlanView; label: string; detail: string }[] {
  return [
    {
      value: 'auto',
      label: 'Auto',
      detail: `The itinerary until Fri ${fmt(window.startMs)}, the live view until Sat ${fmt(window.endMs)}, then the itinerary again.`,
    },
    { value: 'live', label: 'Live', detail: 'The live view now, for testing on your phone before the weekend. Set back to Auto after.' },
    { value: 'before', label: 'Itinerary', detail: 'The full itinerary all weekend, with no live view.' },
  ];
}

// Phone-first: Dorian picks what Plan shows every guest, with no code or SQL.
export default function AdminPlanPage() {
  return (
    <PageShell active="more">
      <section className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.16em] text-muted">Plan admin</h2>
          <a href="/admin" className="text-sm text-link">
            Admin
          </a>
        </div>
        <Suspense fallback={<p className="text-[15px] text-muted">Loading…</p>}>
          <PlanAdmin />
        </Suspense>
      </section>
    </PageShell>
  );
}

async function PlanAdmin() {
  await requireAdmin('/admin/plan');
  const [view, { cards, edits }, surprise] = await Promise.all([planView(), loadItinerary(), setting(SURPRISE_KEY)]);
  return (
    <>
      <GuestsSee>
        <ModeSwitch label="Plan view" choices={choices(weekendWindow(cards))} current={view} action={setPlanView} />
        <p className="px-1 text-sm text-muted">Phones pick up a change on their next load.</p>
      </GuestsSee>

      <AdminGroup title="Zach's surprise">
        <ModeSwitch
          label="Zach's surprise"
          choices={[
            {
              value: 'on',
              label: 'On',
              detail:
                'Before the weekend Zach sees each event with its time and a vague title, and only Plan and Me. Once Plan is live he sees the event happening now, and the other tabs open. After the weekend he sees everything.',
            },
            { value: 'off', label: 'Off', detail: 'Zach sees the real plan and every tab, like any guest.' },
          ]}
          current={surprise === false ? 'off' : 'on'}
          action={setSurprise}
        />
        <p className="px-1 text-sm text-muted">The live switch above also moves Zach: Live opens his tabs, Itinerary hides them.</p>
      </AdminGroup>

      <AdminGroup title="Times and places">
        <p className="text-[15px] text-body">
          Move an event or change where it is. Plan, the calendar file and the live view all follow. Reset puts back the
          original, so a TBD event goes back to TBD.
        </p>
        <ul className="flex flex-col gap-3">
          {cards.map((card, i) => {
            const original = contentCards[i];
            const edited = card.tag in edits.cards;
            return (
              <li key={card.tag}>
                <details className="rounded-xl bg-card px-[18px] py-3">
                  <summary className="flex min-h-11 cursor-pointer flex-col justify-center gap-0.5">
                    <span className="flex items-center gap-2.5 text-base font-semibold text-link">
                      {card.title}
                      {edited && <Tag>Edited</Tag>}
                    </span>
                    <span className="text-[14px] text-body">
                      {card.day === 'fri' ? 'Fri' : 'Sat'} · {timeRange(card)}
                      {card.place && ` · ${card.place}`}
                    </span>
                  </summary>
                  {edited && (
                    <p className="pt-2 text-[13px] text-muted">
                      Original: {timeRange(original)}
                      {(original.place ?? original.address) && ` · ${original.place ?? original.address}`}
                    </p>
                  )}
                  <EventEditForm
                    tag={card.tag}
                    dayDate={DAY_DATES[card.day]}
                    edited={edited}
                    values={{
                      start: card.start ?? '',
                      end: card.end ?? '',
                      place: card.place ?? '',
                      address: card.address ?? '',
                    }}
                  />
                </details>
              </li>
            );
          })}
        </ul>
      </AdminGroup>
    </>
  );
}
