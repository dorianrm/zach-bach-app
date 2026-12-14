'use client';

import { useActionState } from 'react';
import { useToast } from '@/components/Toast';
import { undoLast, type AwardResult } from './actions';
import { Spinner } from './ConfirmAction';

// Undo for the last award, fixed just above the tab bar, so it is one tap away right after a
// wrong tap, wherever the page is scrolled. The toast sits above it (ToastProvider `lift`).
export function UndoBar({ undoText }: { undoText: string | null }) {
  const toast = useToast();
  const [, undoAction, undoPending] = useActionState(async (): Promise<AwardResult> => {
    const result = await undoLast();
    toast(result);
    return result;
  }, {});
  return (
    <div className="fixed inset-x-0 bottom-[calc(72px+8px+env(safe-area-inset-bottom))] px-6">
      <form
        action={undoAction}
        className="mx-auto flex max-w-xl items-center gap-3 rounded-full border border-line bg-card py-1.5 pr-1.5 pl-[18px] shadow-lg"
      >
        <p className="min-w-0 flex-1 truncate text-sm text-body">{undoText ? `Last award: ${undoText}` : 'No awards to undo.'}</p>
        <button
          type="submit"
          disabled={undoPending || !undoText}
          aria-label="Undo last"
          className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-line px-5 text-sm font-semibold text-text transition active:scale-[0.97] disabled:opacity-50"
        >
          {undoPending && <Spinner />}
          {undoPending ? 'Undoing…' : 'Undo'}
        </button>
      </form>
    </div>
  );
}
