'use client';

import { useState } from 'react';
import { useFormStatus } from 'react-dom';
import { signOut } from './actions';

// Two taps: a guest who signs out by mistake needs their PIN to get back in, and a forgotten
// PIN means finding Dorian.
export function SignOut({ linkClass }: { linkClass: string }) {
  const [asking, setAsking] = useState(false);

  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className={`${linkClass} w-full`}>
        Sign out
      </button>
    );
  }
  return (
    <form action={signOut} className="flex flex-col gap-3 rounded-xl bg-card p-4">
      <p className="text-[15px] text-body">You need your PIN to sign back in.</p>
      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => setAsking(false)}
          className="min-h-11 flex-1 rounded-full border border-line px-4 text-sm font-semibold text-text"
        >
          Stay signed in
        </button>
        <Confirm />
      </div>
    </form>
  );
}

function Confirm() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="min-h-11 flex-1 rounded-full bg-live px-4 text-sm font-semibold text-on-highlight disabled:opacity-60"
    >
      {pending ? 'Signing out…' : 'Yes, sign out'}
    </button>
  );
}
