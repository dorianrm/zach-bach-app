'use client';

import { useActionState } from 'react';
import { Button } from '@/components/Button';
import { pinInput } from '../../join/JoinForm';
import { changePin, type ChangePinState } from '../actions';

const field = 'flex min-w-0 flex-col gap-2 text-sm text-body';

export function PinForm() {
  const [state, action, pending] = useActionState<ChangePinState, FormData>(changePin, {});

  if (state.done) {
    return (
      <div className="flex flex-col gap-4 rounded-xl bg-card p-[18px]">
        <p className="text-[15px] leading-normal text-body">
          Your PIN is changed. Your other phones are signed out. Use the new PIN there.
        </p>
        <Button href="/more">Done</Button>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-4 rounded-xl bg-card p-[18px]">
      <label className={field}>
        Current PIN
        <input name="current" type="password" inputMode="numeric" pattern="\d{4}" maxLength={4} autoComplete="off" required autoFocus className={pinInput} />
      </label>

      {/* Side by side, so the submit button fits above the tab bar on a phone. */}
      <div className="grid grid-cols-2 gap-3">
        <label className={field}>
          New 4-digit PIN
          <input name="pin" type="password" inputMode="numeric" pattern="\d{4}" maxLength={4} autoComplete="off" required className={pinInput} />
        </label>
        <label className={field}>
          Type it again
          <input name="confirm" type="password" inputMode="numeric" pattern="\d{4}" maxLength={4} autoComplete="off" required className={pinInput} />
        </label>
      </div>

      <p aria-live="polite" className="min-h-5 text-sm font-semibold text-highlight">
        {state.error}
      </p>

      <div className="flex gap-3">
        <Button variant="secondary" href="/more" className="flex-1">
          Back
        </Button>
        <Button type="submit" disabled={pending} className="flex-1">
          {pending ? 'Checking…' : 'Change PIN'}
        </Button>
      </div>
    </form>
  );
}
