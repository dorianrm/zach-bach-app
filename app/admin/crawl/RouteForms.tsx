'use client';

import { startTransition, useActionState, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import type { Category, ChallengeKind } from '@/content/crawl';
import type { ChallengeView } from '@/lib/crawl';
import { ANYTIME, KINDS, STOP_CATEGORIES } from '@/lib/route-edit';
import type { AwardResult } from './actions';
import { Spinner } from './ConfirmAction';
import { deleteChallenge, deleteStop, moveStop, saveChallenge, saveStop, setChallengeSkipped, setStopSkipped } from './route-actions';

type Action = (prev: AwardResult, form: FormData) => Promise<AwardResult>;

const field =
  'min-h-11 rounded-xl border border-line bg-bg px-3 text-[15px] text-text placeholder:text-muted focus-visible:outline-2 focus-visible:outline-link';
const label = 'flex flex-col gap-2 text-sm text-body';
const chip =
  'inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full border border-line px-4 py-2 text-center text-sm font-semibold text-text transition active:scale-95 has-checked:border-highlight has-checked:bg-highlight has-checked:text-on-highlight has-focus-visible:outline-2 has-focus-visible:outline-link';

// Runs a Route action and shows its answer as a toast. `onOk` runs after a save that worked.
function useRouteAction(action: Action, onOk?: () => void) {
  const toast = useToast();
  return useActionState(async (prev: AwardResult, form: FormData) => {
    const result = await action(prev, form);
    if (result.message) onOk?.();
    toast(result);
    return result;
  }, {});
}

// A tap-to-open panel holding one form. It closes after a save that worked. Forms are sent
// by hand, not with `action`: React would reset the fields on an error too, losing what
// Dorian typed. A new-row form clears itself after a save instead.
function Panel({ summary, className = '', children }: { summary: ReactNode; className?: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)} className={className}>
      <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-link">{summary}</summary>
      {children(() => setOpen(false))}
    </details>
  );
}

function submitBy(action: (form: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    startTransition(() => action(form));
  };
}

// Two taps: Delete, then Yes.
function DeleteButton({ id, what, action }: { id: string; what: string; action: Action }) {
  const [asking, setAsking] = useState(false);
  const [, run, pending] = useRouteAction(action, () => setAsking(false));
  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className="min-h-11 self-start text-sm font-semibold text-live">
        Delete {what}
      </button>
    );
  }
  return (
    <form action={run} className="flex gap-2">
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={pending} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-live px-4 text-sm font-semibold text-on-highlight disabled:opacity-60">
        {pending && <Spinner />}Yes, delete {what}
      </button>
      <button type="button" onClick={() => setAsking(false)} className="min-h-11 flex-1 rounded-full border border-line text-sm font-semibold text-text">
        Keep
      </button>
    </form>
  );
}

type Stop = { id: string; name: string; address: string; note: string | null };

export function StopForm({ stop }: { stop?: Stop }) {
  return (
    <Panel summary={stop ? 'Edit stop' : '+ Add stop'} className={stop ? '' : 'rounded-xl border border-line px-[18px]'}>
      {(close) => <StopFields stop={stop} close={close} />}
    </Panel>
  );
}

function StopFields({ stop, close }: { stop?: Stop; close: () => void }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [, save, pending] = useRouteAction(saveStop, () => {
    if (!stop) formRef.current?.reset();
    close();
  });
  return (
    <div className="flex flex-col gap-3 pt-2 pb-4">
      <form ref={formRef} onSubmit={submitBy(save)} aria-label={stop ? `Edit ${stop.name}` : 'New stop'} className="flex flex-col gap-3">
        {stop && <input type="hidden" name="id" value={stop.id} />}
        <label className={label}>
          Name
          <input name="name" defaultValue={stop?.name} maxLength={60} autoComplete="off" className={field} />
        </label>
        <label className={label}>
          Address
          <input name="address" defaultValue={stop?.address} maxLength={120} autoComplete="off" placeholder="Street, Portland, OR" className={field} />
        </label>
        <label className={label}>
          Note (optional)
          <input name="note" defaultValue={stop?.note ?? ''} maxLength={160} autoComplete="off" className={field} />
        </label>
        <Button type="submit" disabled={pending}>
          {pending && <Spinner />}
          {stop ? 'Save stop' : 'Add stop'}
        </Button>
      </form>
      {stop && <DeleteButton id={stop.id} what="stop" action={deleteStop} />}
    </div>
  );
}

export function MoveButtons({ id, name, up, down }: { id: string; name: string; up: boolean; down: boolean }) {
  const [, move, pending] = useRouteAction(moveStop);
  const arrow = (direction: 'up' | 'down', enabled: boolean) => (
    <form action={move}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="direction" value={direction} />
      <button
        type="submit"
        disabled={!enabled || pending}
        aria-label={`Move ${name} ${direction}`}
        className="flex size-11 items-center justify-center rounded-xl border border-line text-text disabled:opacity-35"
      >
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2">
          <path d={direction === 'up' ? 'M3 10l5-5 5 5' : 'M3 6l5 5 5-5'} />
        </svg>
      </button>
    </form>
  );
  return (
    <div className="flex gap-1.5">
      {arrow('up', up)}
      {arrow('down', down)}
    </div>
  );
}

// One tap, no confirm: guests never see an unrevealed stop, so nothing reaches a phone.
export function StopSwitch({ id, name, skipped }: { id: string; name: string; skipped: boolean }) {
  const [, run, pending] = useRouteAction(setStopSkipped);
  return (
    <form action={run}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="skipped" value={String(!skipped)} />
      <button
        type="submit"
        disabled={pending}
        aria-label={`Turn ${name} ${skipped ? 'on' : 'off'}`}
        className="min-h-11 rounded-full border border-line px-4 text-sm font-semibold text-text disabled:opacity-35"
      >
        {skipped ? 'Turn on' : 'Turn off'}
      </button>
    </form>
  );
}

// Same switch for one challenge: a game the bar does not have free goes off, and back on later.
export function ChallengeSwitch({ id, title, skipped }: { id: string; title: string; skipped: boolean }) {
  const [, run, pending] = useRouteAction(setChallengeSkipped);
  return (
    <form action={run}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="skipped" value={String(!skipped)} />
      <button
        type="submit"
        disabled={pending}
        aria-label={`Turn ${title} ${skipped ? 'on' : 'off'}`}
        className="min-h-11 rounded-full border border-line px-4 text-sm font-semibold text-text disabled:opacity-35"
      >
        {skipped ? 'Turn on' : 'Turn off'}
      </button>
    </form>
  );
}

type StopPick = { id: string; name: string };

export function ChallengeForm({ challenge, stopId, stops }: { challenge?: ChallengeView; stopId: string | null; stops: StopPick[] }) {
  return (
    <Panel summary={challenge ? 'Edit' : '+ Add challenge'}>{(close) => <ChallengeFields challenge={challenge} stopId={stopId} stops={stops} close={close} />}</Panel>
  );
}

function ChallengeFields({ challenge, stopId, stops, close }: { challenge?: ChallengeView; stopId: string | null; stops: StopPick[]; close: () => void }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [stop, setStop] = useState(stopId ?? ANYTIME);
  const [kind, setKind] = useState<ChallengeKind>(challenge?.kind ?? 'award');
  const [category, setCategory] = useState<Category>(challenge && challenge.category !== 'all_night' ? challenge.category : 'bar_game');
  const [, save, pending] = useRouteAction(saveChallenge, () => {
    if (!challenge) {
      formRef.current?.reset();
      setKind('award');
    }
    close();
  });
  const where = stop === ANYTIME ? 'Anytime' : (stops.find((s) => s.id === stop)?.name ?? 'the stop');

  return (
    <div className="flex flex-col gap-3 pt-2 pb-4">
      <form ref={formRef} onSubmit={submitBy(save)} aria-label={challenge ? `Edit ${challenge.title}` : `New challenge for ${where}`} className="flex flex-col gap-4">
        {challenge && <input type="hidden" name="id" value={challenge.id} />}
        <label className={label}>
          Stop
          <select name="stop" value={stop} onChange={(e) => setStop(e.target.value)} className={field}>
            {stops.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
            <option value={ANYTIME}>Anytime (all night)</option>
          </select>
        </label>
        <label className={label}>
          Title
          <input name="title" defaultValue={challenge?.title} maxLength={60} autoComplete="off" className={field} />
        </label>
        <label className={label}>
          Subtitle (optional)
          <textarea name="details" defaultValue={challenge?.details ?? ''} maxLength={160} rows={2} className={`${field} py-2.5`} />
        </label>
        {stop !== ANYTIME && (
          <fieldset className="flex flex-col gap-2">
            <legend className="pb-2 text-sm text-body">Type</legend>
            <div className="flex flex-wrap gap-2">
              {STOP_CATEGORIES.map((c) => (
                <label key={c.value} className={chip}>
                  <input type="radio" name="category" value={c.value} checked={category === c.value} onChange={() => setCategory(c.value)} className="sr-only" />
                  {c.label}
                </label>
              ))}
            </div>
            <p className="text-[13px] text-muted">What it is. It only changes how the Crawl tab shows it, never the points.</p>
          </fieldset>
        )}
        <fieldset className="flex flex-col gap-2">
          <legend className="pb-2 text-sm text-body">How it scores</legend>
          <div className="grid grid-cols-2 gap-2">
            {KINDS.map((k) => (
              <label key={k.value} className={chip}>
                <input type="radio" name="kind" value={k.value} checked={kind === k.value} onChange={() => setKind(k.value)} className="sr-only" />
                {k.label}
              </label>
            ))}
          </div>
        </fieldset>
        {(kind === 'award' || kind === 'first') && (
          <label className={label}>
            Points
            <input name="points" inputMode="numeric" defaultValue={challenge && challenge.kind === kind ? challenge.points : 2} className={`${field} w-24`} />
          </label>
        )}
        {kind === 'placement' && <p className="font-mono text-[13px] font-medium text-muted">1st 3 · 2nd 2 · 3rd 1</p>}
        {kind === 'per_member' && (
          <label className={label}>
            Most members per team
            <input name="max" inputMode="numeric" defaultValue={challenge?.max ?? 3} className={`${field} w-24`} />
          </label>
        )}
        <label className={label}>
          Checklist (optional, one item per line)
          <textarea name="items" defaultValue={challenge?.items?.join('\n') ?? ''} rows={3} className={`${field} py-2.5`} />
        </label>
        <Button type="submit" disabled={pending}>
          {pending && <Spinner />}
          {challenge ? 'Save challenge' : `Add to ${where}`}
        </Button>
      </form>
      {challenge && <DeleteButton id={challenge.id} what="challenge" action={deleteChallenge} />}
    </div>
  );
}
