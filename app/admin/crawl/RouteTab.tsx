import { Fragment } from 'react';
import { AdminGroup } from '@/components/AdminGroup';
import { loadRoute, type ChallengeView } from '@/lib/crawl';
import { badge, STOP_CATEGORIES } from '@/lib/route-edit';
import { ChallengeForm, ChallengeSwitch, MoveButtons, StopForm, StopSwitch } from './RouteForms';

const typeLabel = (c: ChallengeView) => STOP_CATEGORIES.find((s) => s.value === c.category)?.label;

const Chevron = () => (
  <svg aria-hidden viewBox="0 0 20 20" className="size-5 shrink-0 text-muted transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m5 8 5 5 5-5" />
  </svg>
);

// Every stop in guest order, then the anytime challenges. Each can be edited from here, and
// new stops and challenges added. Only hidden stops move, turn off or delete: revealed ones are
// on every phone, and "Reveal next" follows this order. Off stops sit below every on stop.
export async function RouteTab() {
  const route = await loadRoute();
  const current = route.stops.filter((s) => s.revealed).at(-1);
  const firstOff = route.stops.findIndex((s) => s.skipped);
  const onCount = firstOff === -1 ? route.stops.length : firstOff;
  const picks = route.stops.map((s) => ({ id: s.id, name: s.name }));

  const challenges = (list: ChallengeView[], stopId: string | null) => (
    <ul className="flex flex-col divide-y divide-line border-t border-line">
      {list.map((c) => (
        <li key={c.id} aria-label={c.title} className={`flex flex-col py-1 ${c.skipped ? 'opacity-70' : ''}`}>
          <div className="flex items-center gap-3 pt-2">
            <span className="min-w-0 flex-1 text-[15px] text-text">{c.title}</span>
            {c.skipped && <span className="shrink-0 rounded-full bg-line px-2 py-0.5 font-mono text-[11px] font-bold text-muted">Off</span>}
            <span className="shrink-0 rounded-full bg-line px-2 py-0.5 font-mono text-[11px] font-bold text-body">
              {stopId === null ? badge(c) : `${typeLabel(c)} · ${badge(c)}`}
            </span>
          </div>
          <div className="flex justify-end pb-1">
            <ChallengeSwitch id={c.id} title={c.title} skipped={c.skipped} />
          </div>
          <ChallengeForm challenge={c} stopId={stopId} stops={picks} />
        </li>
      ))}
      {list.length === 0 && <li className="py-3 text-[15px] text-muted">No challenges yet.</li>}
    </ul>
  );

  return (
    <AdminGroup title="Route">
      <p className="text-[15px] text-body">Stops show to guests in this order. Revealed stops stay put. Hidden ones can move, be turned off or be deleted. Off stops are skipped.</p>
      {route.stops.map((s, i) => {
        const hidden = !s.revealed;
        const status = s === current ? 'Current' : s.revealed ? 'Done' : s.skipped ? 'Off' : 'Hidden';
        return (
          <Fragment key={s.id}>
            {i === firstOff && <h3 className="pt-2 text-sm font-semibold text-muted">Off. Skipped when you reveal the next stop.</h3>}
            <section aria-label={s.name} className={`rounded-xl bg-card px-[18px] py-2 ${s.skipped ? 'opacity-70' : ''}`}>
              <details className="group flex flex-col">
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
                  <span className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${s === current ? 'bg-highlight text-on-highlight' : 'bg-line text-body'}`}>
                    {s.skipped ? status : `${i + 1} · ${status}`}
                  </span>
                  <h4 className="min-w-0 flex-1 text-lg font-semibold text-text">{s.name}</h4>
                  <Chevron />
                </summary>
                <div className="flex flex-col gap-2 pb-2.5">
                  {hidden && (
                    <div className="flex items-center justify-end gap-1.5">
                      {!s.skipped && (
                        <MoveButtons
                          id={s.id}
                          name={s.name}
                          up={i > 0 && !route.stops[i - 1].revealed}
                          down={i < onCount - 1}
                        />
                      )}
                      <StopSwitch id={s.id} name={s.name} skipped={s.skipped} />
                    </div>
                  )}
                  <div>
                    <p className="text-[13px] text-muted">{s.address}</p>
                    {s.note && <p className="pt-1 text-sm text-body">{s.note}</p>}
                  </div>
                  <StopForm stop={s} />
                  {challenges(s.challenges, s.id)}
                  <ChallengeForm stopId={s.id} stops={picks} />
                </div>
              </details>
            </section>
          </Fragment>
        );
      })}
      <StopForm />
      <section aria-label="Anytime" className="rounded-xl bg-card px-[18px] py-2">
        <details className="group flex flex-col">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
            <span className="shrink-0 rounded-full bg-line px-2 py-0.5 font-mono text-[11px] font-bold text-body">Anytime · all night</span>
            <span className="flex-1" />
            <Chevron />
          </summary>
          <div className="flex flex-col gap-2 pb-2.5">
            {challenges(route.anytime, null)}
            <ChallengeForm stopId={null} stops={picks} />
          </div>
        </details>
      </section>
    </AdminGroup>
  );
}
