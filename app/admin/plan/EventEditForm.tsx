'use client';

import { startTransition, useActionState } from 'react';
import { Button } from '@/components/Button';
import { Spinner } from '@/app/admin/crawl/ConfirmAction';
import { saveCardEdit, type EditResult } from './actions';

type Props = {
  tag: string;
  dayDate: string; // '2026-12-18': the start must stay on this day.
  values: { start: string; end: string; place: string; address: string }; // What guests see now.
  edited: boolean;
};

const field =
  'h-11 w-full min-w-0 rounded-xl border border-line bg-bg px-3 text-[15px] text-text placeholder:text-muted focus-visible:outline-2 focus-visible:outline-link';
const label = 'flex flex-col gap-1.5 text-sm text-body';

// One event's times and place. Blank place or address: it shows none (no address, no map link).
// A phone's time picker cannot always be cleared, so Reset is the way back to TBD.
export function EventEditForm({ tag, dayDate, values, edited }: Props) {
  const [state, action, pending] = useActionState<EditResult, FormData>(saveCardEdit, {});
  return (
    // onSubmit, not action={action}: React resets the fields after an action, also one that
    // returns an error, so a refused save would wipe what was typed. A save puts the saved
    // values back through the key below.
    <form
      onSubmit={(e) => {
        e.preventDefault();
        // The submitter adds intent (save or reset), which the button that was tapped sends.
        const form = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(() => action(form));
      }}
      className="flex flex-col gap-3 pt-3"
    >
      <input type="hidden" name="tag" value={tag} />
      {/* A new key after each save or reset, so the fields show the saved values. */}
      <Fields key={Object.values(values).join('|')} dayDate={dayDate} values={values} />
      <p aria-live="polite" className={`min-h-5 text-sm font-semibold ${state.error ? 'text-highlight' : 'text-body'}`}>
        {state.error ?? state.message}
      </p>
      <div className="flex gap-2.5">
        <Button type="submit" name="intent" value="save" disabled={pending} className="flex-1">
          {pending && <Spinner />}
          {pending ? 'Saving…' : 'Save'}
        </Button>
        {edited && (
          <Button type="submit" name="intent" value="reset" variant="secondary" disabled={pending}>
            Reset
          </Button>
        )}
      </div>
    </form>
  );
}

function Fields({ dayDate, values }: Pick<Props, 'dayDate' | 'values'>) {
  return (
    <div className="flex flex-col gap-3">
      {/* One per row: side by side, a phone cuts off the time. A blank start keeps the event
          TBD, so a TBD event can get a place before it has a time. */}
      <label className={label}>
        Start
        <input
          name="start"
          type="datetime-local"
          defaultValue={values.start}
          min={`${dayDate}T00:00`}
          max={`${dayDate}T23:59`}
          className={field}
        />
      </label>
      <label className={label}>
        End
        <input name="end" type="datetime-local" defaultValue={values.end} min={`${dayDate}T00:00`} className={field} />
      </label>
      <label className={label}>
        Place
        <input name="place" maxLength={120} autoComplete="off" defaultValue={values.place} className={field} />
      </label>
      <label className={label}>
        Address (for the map link)
        <input name="address" maxLength={120} autoComplete="off" defaultValue={values.address} className={field} />
      </label>
    </div>
  );
}
