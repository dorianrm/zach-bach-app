'use client';

import { useState } from 'react';
import { useFormStatus } from 'react-dom';
import { Spinner } from '@/app/admin/crawl/ConfirmAction';
import { resetPin } from '../actions';

// Two taps, like Remove on Crawl Scores: a reset signs the guest out at once, so a stray tap
// in a bar must change nothing.
export function ResetPin({ guestId, name }: { guestId: string; name: string }) {
  const [asking, setAsking] = useState(false);

  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="min-h-11 shrink-0 rounded-full border border-line px-4 text-sm font-semibold text-text"
      >
        Reset
      </button>
    );
  }
  return (
    <form action={resetPin} className="flex flex-col gap-2">
      <input type="hidden" name="guestId" value={guestId} />
      <Confirm name={name} />
      <button type="button" onClick={() => setAsking(false)} className="min-h-11 rounded-full border border-line px-4 text-sm font-semibold text-text">
        Keep
      </button>
    </form>
  );
}

function Confirm({ name }: { name: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-live px-4 text-sm font-semibold text-on-highlight disabled:opacity-60"
    >
      {pending && <Spinner />}Yes, sign out {name}
    </button>
  );
}
