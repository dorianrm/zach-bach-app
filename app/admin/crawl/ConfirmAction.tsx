'use client';

import { useActionState, useRef } from 'react';
import { useToast } from '@/components/Toast';

type Props = { summary: string; body: string; button: string; done: string; action: () => Promise<void> };

// Two taps for anything every phone sees: open the panel, then confirm. The confirm button is
// red, because it is used only for resets that wipe the night. While the server works the button says so. When it is done, the panel closes and a toast says what changed.
export function ConfirmAction({ summary, body, button, done, action }: Props) {
  const toast = useToast();
  const panel = useRef<HTMLDetailsElement>(null);
  const [, run, pending] = useActionState(async () => {
    await action();
    panel.current?.removeAttribute('open');
    toast({ message: done, at: Date.now() });
    return null;
  }, null);

  return (
    <details ref={panel} className="rounded-xl bg-card p-[18px]">
      <summary className="cursor-pointer text-base font-semibold text-link">{summary}</summary>
      <div className="flex flex-col gap-3 pt-3">
        <p className="text-[15px] text-body">{body}</p>
        <form action={run}>
          <button
            type="submit"
            disabled={pending}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-live px-[18px] text-sm font-semibold text-on-highlight transition active:scale-[0.97] disabled:opacity-60"
          >
            {pending && <Spinner />}
            {pending ? 'Working…' : button}
          </button>
        </form>
      </div>
    </details>
  );
}

export function Spinner() {
  return <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />;
}
