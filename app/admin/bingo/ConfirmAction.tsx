'use client';

import { useActionState, useEffect, useRef, type ReactNode } from 'react';
import type { AdminResult } from './actions';

type Props = {
  summary: string;
  button: string;
  pendingLabel: string;
  action: (prev: AdminResult, form: FormData) => Promise<AdminResult>;
  guestId?: string;
  // False hides the panel but keeps the last message, e.g. on a row whose win was just removed.
  show?: boolean;
  // Extra inputs sent with the form, such as the place to give.
  fields?: ReactNode;
  // The row looks like a button: 'primary' for the main step on a card (Confirm), 'secondary'
  // for its alternative (Not a bingo). Without it, a quiet link row.
  look?: 'primary' | 'secondary';
  // True for a step that wipes something (a card, every card): the confirm button is red.
  danger?: boolean;
  children: ReactNode;
};

const summaryLook = {
  link: 'cursor-pointer text-base font-semibold text-link',
  primary:
    'flex min-h-11 cursor-pointer list-none items-center justify-center rounded-full bg-primary px-[18px] text-sm font-semibold text-hero-text',
  secondary:
    'flex min-h-11 cursor-pointer list-none items-center justify-center rounded-full border border-line px-[18px] text-sm font-semibold text-link',
};

// Two taps, so a stray tap in a bar changes nothing. After the second tap the panel closes
// and says what changed, right where Dorian tapped.
export function ConfirmAction(props: Props) {
  const [result, action, pending] = useActionState(props.action, {});
  const panel = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    if (result.at && panel.current) panel.current.open = false;
  }, [result.at]);

  return (
    <>
      {props.show !== false && (
        <details ref={panel} className="rounded-xl bg-card p-[18px] [li_&]:p-0 [&_summary::-webkit-details-marker]:hidden">
          <summary className={summaryLook[props.look ?? 'link']}>{props.summary}</summary>
          <div className="flex flex-col gap-3 pt-3">
            <p className="text-[15px] text-body">{props.children}</p>
            <form action={action} className="flex flex-col gap-3">
              {props.guestId && <input type="hidden" name="guestId" value={props.guestId} />}
              {props.fields}
              <button
                type="submit"
                disabled={pending}
                className={`min-h-11 w-full rounded-full px-[18px] text-sm font-semibold disabled:opacity-60 ${
                  props.danger ? 'bg-live text-on-highlight' : 'bg-primary text-hero-text'
                }`}
              >
                {pending ? props.pendingLabel : props.button}
              </button>
            </form>
          </div>
        </details>
      )}
      <p role="status" className="text-sm font-semibold text-highlight empty:hidden">
        {result.message}
      </p>
    </>
  );
}
