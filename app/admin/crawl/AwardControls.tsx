'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/Toast';
import type { ChallengeView } from '@/lib/crawl';
import { award, placement, type AwardResult } from './actions';
import { Spinner } from './ConfirmAction';
import { Chip } from './Chip';

type Team = { id: string; name: string };
// scored: live points per challenge id, then per team id.
type Scored = Record<string, Record<string, number>>;
type Props = { teams: Team[]; current: ChallengeView[]; anytime: ChallengeView[]; scored: Scored; final: boolean };

const PLACES = ['1st', '2nd', '3rd'];

export const teamButton =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-[18px] text-sm font-semibold text-hero-text transition active:scale-[0.97] disabled:opacity-60';

type Action = (prev: AwardResult, form: FormData) => Promise<AwardResult>;

// The current stop's challenges, then Anytime folded under one row. Tap a challenge, then the
// team, in a sheet over the page. After the final, points are locked.
export function AwardControls({ teams, current, anytime, scored, final }: Props) {
  const [picked, setPicked] = useState<ChallengeView | null>(null);
  if (final) {
    return <p className="rounded-xl bg-card p-[18px] text-[15px] text-body">The crawl is final. Points are locked.</p>;
  }
  if (current.length + anytime.length === 0) {
    return <p className="rounded-xl bg-card p-[18px] text-[15px] text-muted">No challenges yet. Reveal a stop or run the seed.</p>;
  }
  const rows = (list: ChallengeView[]) => (
    <ul className="flex flex-col">
      {list.map((c) => (
        <ChallengeRow key={c.id} challenge={c} teams={teams} scored={scored[c.id] ?? {}} onPick={() => setPicked(c)} />
      ))}
    </ul>
  );

  return (
    <div className="flex flex-col">
      {rows(current)}
      {anytime.length > 0 &&
        (current.length === 0 ? (
          rows(anytime)
        ) : (
          // Folded, so the current stop stays on the first screen. Open, it stays open after a save.
          <details className="group">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 border-b border-line text-[15px] font-semibold text-muted">
              Anytime ({anytime.length})
              <Chevron className="rotate-90 group-open:-rotate-90" />
            </summary>
            {rows(anytime)}
          </details>
        ))}
      {picked && <AwardSheet key={picked.id} challenge={picked} teams={teams} scored={scored[picked.id] ?? {}} onClose={() => setPicked(null)} />}
    </div>
  );
}

// The points pill: the same text and colors as the guest Crawl tab, so a challenge reads the same.
function pill(c: ChallengeView): { text: string; tone: string } {
  if (c.kind === 'placement') return { text: '3·2·1', tone: 'bg-link/15 text-link' };
  if (c.kind === 'first') return { text: `1st +${c.points}`, tone: 'bg-live/15 text-live' };
  if (c.kind === 'per_member') return { text: '+1 ea', tone: 'bg-highlight/15 text-highlight' };
  return { text: `+${c.points}`, tone: 'bg-highlight/15 text-highlight' };
}

// What a row says under the title: how it scores, or that it is done.
function status(c: ChallengeView, teams: Team[], scored: Record<string, number>): { text: string; done: boolean } {
  if (c.kind === 'first') {
    const holder = teams.find((t) => (scored[t.id] ?? 0) > 0);
    return holder ? { text: `Taken by ${holder.name}`, done: true } : { text: 'First team to do it', done: false };
  }
  if (c.kind === 'placement') {
    return Object.keys(scored).length > 0 ? { text: 'Placed', done: true } : { text: 'Team vs team', done: false };
  }
  if (c.kind === 'per_member') {
    const max = c.max ?? 0;
    const full = teams.every((t) => (scored[t.id] ?? 0) >= max);
    return full ? { text: 'Every team at the max', done: true } : { text: `+1 per member, max ${max}`, done: false };
  }
  return { text: 'Any team can score', done: false };
}

// One challenge as a row. A done row stays tappable: the sheet says who has it.
function ChallengeRow({ challenge, teams, scored, onPick }: { challenge: ChallengeView; teams: Team[]; scored: Record<string, number>; onPick: () => void }) {
  const p = pill(challenge);
  const s = status(challenge, teams, scored);
  return (
    <li>
      <button type="button" onClick={onPick} className="flex min-h-14 w-full items-center gap-3 border-b border-line py-2 text-left transition active:scale-[0.99]">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className={`text-[15px] font-semibold ${s.done ? 'text-muted' : 'text-text'}`}>{challenge.title}</span>
          <span className="text-[13px] text-muted">{s.text}</span>
        </span>
        <span className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${p.tone}`}>{p.text}</span>
        {s.done ? <Check /> : <Chevron />}
      </button>
    </li>
  );
}

// The give buttons for one challenge, in a sheet over the page. A native modal dialog, so the
// page behind cannot be tapped and focus stays inside. Any answer closes it and shows as a
// toast, so a second tap cannot give the points twice.
function AwardSheet({ challenge, teams, scored, onClose }: { challenge: ChallengeView; teams: Team[]; scored: Record<string, number>; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const toast = useToast();
  // No cleanup: a dialog leaves the top layer when it unmounts. A close() in cleanup would fire
  // `close` after React's dev double mount, and shut the sheet at once.
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);
  const withToast =
    (action: Action): Action =>
    async (prev, form) => {
      const result = await action(prev, form);
      ref.current?.close();
      toast(result);
      return result;
    };
  const [, awardAction, awardPending] = useActionState(withToast(award), {});
  const [, placeAction, placePending] = useActionState(withToast(placement), {});
  const p = pill(challenge);

  return (
    <dialog
      ref={ref}
      aria-labelledby="award-sheet-title"
      onClose={onClose}
      className="inset-x-0 mx-auto mt-auto mb-0 max-h-[85dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl border-t border-line bg-card px-5 pt-4 pb-[calc(24px+env(safe-area-inset-bottom))] text-text backdrop:bg-bg/75"
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <h2 id="award-sheet-title" className="min-w-0 flex-1 text-xl font-semibold">
            {challenge.title}
          </h2>
          <span className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${p.tone}`}>{p.text}</span>
          <button type="button" aria-label="Close" onClick={() => ref.current?.close()} className="flex size-11 shrink-0 items-center justify-center rounded-full bg-line text-text">
            <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round">
              <path d="M5 5l10 10M15 5L5 15" />
            </svg>
          </button>
        </div>
        {/* The rules, tiebreak included, so a close call is settled without leaving the sheet. */}
        {challenge.details && <p className="-mt-2 text-sm leading-[1.4] text-muted">{challenge.details}</p>}
        <GiveControls
          challenge={challenge}
          teams={teams}
          scored={scored}
          awardAction={awardAction}
          awardPending={awardPending}
          placeAction={placeAction}
          placePending={placePending}
        />
      </div>
    </dialog>
  );
}

function Chevron({ className = '' }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className={`size-4 shrink-0 text-muted transition ${className}`} fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 5l5 5-5 5" />
    </svg>
  );
}

function Check() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4 shrink-0 text-highlight" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4.5 10.5l3.5 3.5 7.5-8" />
    </svg>
  );
}

type GiveProps = {
  challenge: ChallengeView;
  teams: Team[];
  scored: Record<string, number>;
  awardAction: (form: FormData) => void;
  awardPending: boolean;
  placeAction: (form: FormData) => void;
  placePending: boolean;
};

// The buttons that give one challenge's points, by how it scores. Live and Scores both use them.
export function GiveControls({ challenge, teams, scored, awardAction, awardPending, placeAction, placePending }: GiveProps) {
  if (challenge.kind === 'first') return <FirstTo challenge={challenge} teams={teams} scored={scored} action={awardAction} pending={awardPending} />;
  if (challenge.kind === 'per_member') return <PerMember challenge={challenge} teams={teams} scored={scored} action={awardAction} pending={awardPending} />;
  if (challenge.kind === 'placement') {
    // One placement per challenge: a second would give 3/2/1 twice.
    if (Object.keys(scored).length > 0) {
      return <p className="text-[15px] text-body">Placed. To change it, remove it on Scores, then enter it again.</p>;
    }
    return (
      <form action={placeAction} className="flex flex-col gap-4">
        <input type="hidden" name="challengeId" value={challenge.id} />
        {PLACES.slice(0, Math.min(3, teams.length)).map((place, i) => (
          <fieldset key={place} className="flex flex-col gap-2">
            <legend className="pb-2 text-sm text-body">
              {place} (+{3 - i}){i === 2 ? ', optional' : ''}
            </legend>
            <div className="flex flex-wrap gap-2">
              {teams.map((t) => (
                <Chip key={t.id} name={['first', 'second', 'third'][i]} value={t.id} label={t.name} defaultChecked={false} />
              ))}
            </div>
          </fieldset>
        ))}
        <button type="submit" disabled={placePending} className={teamButton}>
          {placePending && <Spinner />}
          {placePending ? 'Saving…' : 'Save placement'}
        </button>
      </form>
    );
  }
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="pb-2 text-sm text-body">Tap the team that won</legend>
      <div className="flex flex-col gap-2">
        {teams.map((t) => (
          <form key={t.id} action={awardAction} className="flex flex-col">
            <input type="hidden" name="challengeId" value={challenge.id} />
            <input type="hidden" name="teamId" value={t.id} />
            <button type="submit" disabled={awardPending} className={teamButton}>
              {awardPending && <Spinner />}+{challenge.points} {t.name}
            </button>
          </form>
        ))}
      </div>
    </fieldset>
  );
}

type PickProps = {
  challenge: ChallengeView;
  teams: Team[];
  scored: Record<string, number>;
  action: (form: FormData) => void;
  pending: boolean;
};

// First to: one team takes it. Once taken, no buttons: undo frees it again.
function FirstTo({ challenge, teams, scored, action, pending }: PickProps) {
  const holder = teams.find((t) => (scored[t.id] ?? 0) > 0);
  if (holder) {
    return <p className="text-[15px] text-body">Taken by {holder.name}. Remove that award to free it.</p>;
  }
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="pb-2 text-sm text-body">Tap the first team to do it</legend>
      <div className="flex flex-col gap-2">
        {teams.map((t) => (
          <form key={t.id} action={action} className="flex flex-col">
            <input type="hidden" name="challengeId" value={challenge.id} />
            <input type="hidden" name="teamId" value={t.id} />
            <button type="submit" disabled={pending} className={teamButton}>
              {pending && <Spinner />}+{challenge.points} {t.name}
            </button>
          </form>
        ))}
      </div>
    </fieldset>
  );
}

// +1 per member, up to the cap per team. One row per team: what it has, then one button
// per count still allowed, so a tap never passes the cap.
function PerMember({ challenge, teams, scored, action, pending }: PickProps) {
  const max = challenge.max ?? 0;
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="pb-2 text-sm text-body">Tap how many members did it</legend>
      <ul className="flex flex-col">
        {teams.map((t) => {
          const has = scored[t.id] ?? 0;
          const left = Math.max(0, max - has);
          return (
            <li key={t.id} aria-label={t.name} className="flex flex-col gap-2 border-b border-line py-2.5 last:border-b-0">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[15px] text-text">{t.name}</p>
                <p className={`font-mono text-[13px] font-bold ${left === 0 ? 'text-highlight' : 'text-body'}`}>
                  {has} of {max}
                </p>
              </div>
              {left > 0 && (
                <div className="flex gap-2">
                  {Array.from({ length: left }, (_, i) => i + 1).map((n) => (
                    <form key={n} action={action} className="flex flex-1">
                      <input type="hidden" name="challengeId" value={challenge.id} />
                      <input type="hidden" name="teamId" value={t.id} />
                      <input type="hidden" name="count" value={n} />
                      <button type="submit" disabled={pending} aria-label={`+${n} ${t.name}`} className={`${teamButton} flex-1`}>
                        +{n}
                      </button>
                    </form>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
