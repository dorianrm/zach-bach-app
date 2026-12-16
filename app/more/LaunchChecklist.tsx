import { AdminGroup } from '@/components/AdminGroup';
import { launchSections } from '@/lib/launch-items';
import { loadLaunch, type LiveCheck } from '@/lib/launch';
import { toggleLaunchStep } from '../admin/actions';

const mark = 'flex size-6 shrink-0 items-center justify-center rounded-full text-sm font-bold';

// The launch checklist, a folded card in the Organizer section on Me. "Check now" rows read the app's own state, so
// they turn green by themselves once Dorian fixes the thing. The other rows are ticked by hand.
export async function LaunchChecklist() {
  const { checks, ticks } = await loadLaunch();
  const gating = checks.filter((c) => c.status !== 'info');
  const manual = launchSections.flatMap((s) => s.steps);
  const done = gating.filter((c) => c.status === 'ok').length + manual.filter((s) => ticks.includes(s.id)).length;
  const total = gating.length + manual.length;

  return (
    // Not opened by code: a tap on a step refreshes the page, and the card stays as it was.
    <details className="rounded-2xl border border-line bg-bar p-4">
      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-base font-semibold text-link">
        Launch checklist
        <span className="text-sm text-highlight">
          {done} of {total} done
        </span>
      </summary>
      <div className="flex flex-col gap-3 pt-3">
      <p className="text-[15px] text-body">
        Work top to bottom. The first group checks the live site by itself. Tap a step in the other groups when you finish it.
      </p>

      <AdminGroup title="Check now">
        <ul className="flex flex-col divide-y divide-line">
          {checks.map((c) => (
            <CheckRow key={c.id} check={c} />
          ))}
        </ul>
      </AdminGroup>

      {launchSections.map((section) => (
        <AdminGroup key={section.title} title={section.title}>
          <ul className="flex flex-col divide-y divide-line">
            {section.steps.map((step) => {
              const on = ticks.includes(step.id);
              return (
                <li key={step.id}>
                  <form action={toggleLaunchStep}>
                    <input type="hidden" name="id" value={step.id} />
                    <input type="hidden" name="done" value={on ? 'false' : 'true'} />
                    <button type="submit" aria-pressed={on} className="flex min-h-14 w-full items-start gap-3 py-3 text-left">
                      <span aria-hidden="true" className={`${mark} border-2 ${on ? 'border-highlight bg-highlight text-on-highlight' : 'border-line text-transparent'}`}>
                        ✓
                      </span>
                      <span className="flex flex-col gap-1">
                        <span className={`text-[15px] font-semibold ${on ? 'text-muted line-through' : 'text-text'}`}>{step.title}</span>
                        <span className="text-sm text-muted">{step.detail}</span>
                      </span>
                    </button>
                  </form>
                  {step.href && !on && (
                    <a href={step.href} className="mb-3 ml-9 inline-block text-sm font-semibold text-link">
                      Open
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        </AdminGroup>
      ))}
      </div>
    </details>
  );
}

function CheckRow({ check }: { check: LiveCheck }) {
  const style =
    check.status === 'ok'
      ? 'bg-highlight text-on-highlight'
      : check.status === 'todo'
        ? 'border-2 border-live text-live'
        : 'border-2 border-line text-muted';
  const symbol = check.status === 'ok' ? '✓' : check.status === 'todo' ? '!' : 'i';
  const word = check.status === 'ok' ? 'Ready' : check.status === 'todo' ? 'Needs work' : 'For information';
  return (
    <li className="flex min-h-14 items-start gap-3 py-3">
      <span aria-hidden="true" className={`${mark} ${style}`}>
        {symbol}
      </span>
      <span className="flex flex-col gap-1">
        <span className="text-[15px] font-semibold text-text">
          {check.title}
          <span className="sr-only">: {word}</span>
        </span>
        <span className="text-sm text-muted">{check.detail}</span>
        {check.href && check.status !== 'ok' && (
          <a href={check.href} className="text-sm font-semibold text-link">
            Open
          </a>
        )}
      </span>
    </li>
  );
}
