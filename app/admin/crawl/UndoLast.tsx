'use client';

import { useActionState } from 'react';
import { useToast } from '@/components/Toast';
import { undoLast, type AwardResult } from './actions';
import { Spinner } from './ConfirmAction';

// Undo for the last award, first under More on Live. Scores has Remove for older awards.
export function UndoLast({ undoText }: { undoText: string | null }) {
  const toast = useToast();
  const [, undoAction, undoPending] = useActionState(async (): Promise<AwardResult> => {
    const result = await undoLast();
    toast(result);
    return result;
  }, {});
  return (
    <form action={undoAction} className="flex items-center gap-3 rounded-xl bg-card p-[18px]">
      <p className="min-w-0 flex-1 text-sm text-body">{undoText ? `Last award: ${undoText}` : 'No awards to undo.'}</p>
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
  );
}
