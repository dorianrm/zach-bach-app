'use client';

import { useActionState, useState } from 'react';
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

// One event's times and place. "No time yet" makes the event TBD: a phone's time picker cannot
// always be cleared. Blank place or address: it shows none (no address, no map link).
export function EventEditForm({ tag, dayDate, values, edited }: Props) {
  const [state, action, pending] = useActionState<EditResult, FormData>(saveCardEdit, {});
  return (
    <form action={action} className="flex flex-col gap-3 pt-3">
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
  const [tbd, setTbd] = useState(!values.start);
  return (
    <div className="flex flex-col gap-3">
      <label className="flex min-h-11 items-center gap-2.5 text-[15px] text-text">
        <input
          name="tbd"
          type="checkbox"
          checked={tbd}
          onChange={(e) => setTbd(e.target.checked)}
          className="size-5 accent-[var(--color-link)]"
        />
        No time yet (TBD)
      </label>
      {/* Disabled fields are not sent, so a TBD save clears both times. One per row: side by
          side, a phone cuts off the time. */}
      <div className="flex flex-col gap-3">
        <label className={label}>
          Start
          <input
            name="start"
            type="datetime-local"
            defaultValue={values.start}
            min={`${dayDate}T00:00`}
            max={`${dayDate}T23:59`}
            required={!tbd}
            disabled={tbd}
            className={`${field} disabled:opacity-50`}
          />
        </label>
        <label className={label}>
          End
          <input
            name="end"
            type="datetime-local"
            defaultValue={values.end}
            min={`${dayDate}T00:00`}
            disabled={tbd}
            className={`${field} disabled:opacity-50`}
          />
        </label>
      </div>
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
