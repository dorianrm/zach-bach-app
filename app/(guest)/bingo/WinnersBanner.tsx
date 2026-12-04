'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { SoonCard } from '@/components/SoonCard';
import { useToast } from '@/components/Toast';
import { teaser } from '@/content/bingo-tiles';
import type { BingoMode } from '@/lib/bingo';
import type { BingoProgress, BingoWinner } from '@/lib/bingo-card';
import { usePolled } from '@/lib/poll';

export const ordinal = (place: number) => ['1st', '2nd', '3rd'][place - 1];

// What the Bingo tab polls: /api/bingo. While bingo is hidden the lists are empty.
export type BingoLive = { mode: BingoMode; winners: BingoWinner[]; progress: BingoProgress[]; blackout: string | null };

const HIDDEN: BingoLive = { mode: 'hidden', winners: [], progress: [], blackout: null };

// The Bingo tab's poll. When Dorian changes the bingo switch, the page loads again from the
// server, so the card shows up, locks or goes away within ~5 s without a pull to refresh.
export function useBingoLive(initial: BingoLive): BingoLive {
  const live = usePolled('/api/bingo', initial);
  const router = useRouter();
  useEffect(() => {
    if (live.mode !== initial.mode) router.refresh();
  }, [live.mode, initial.mode, router]);
  return live;
}

// The big title. The badge shows while one tap would finish a line.
export function BingoTitle({ oneAway = false }: { oneAway?: boolean }) {
  return (
    <div className="flex items-end justify-between gap-3">
      <div className="flex flex-col gap-0.5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-highlight">Dinner · Fogo de Chao</p>
        <h2 className="text-[52px] leading-[0.9] font-black font-stretch-condensed uppercase">Bingo</h2>
      </div>
      {oneAway && (
        <span className="mb-1.5 rounded-full bg-highlight px-3 py-[7px] text-xs font-extrabold text-on-highlight shadow-[0_0_24px_color-mix(in_srgb,var(--color-highlight)_55%,transparent)]">
          1 away!
        </span>
      )}
    </div>
  );
}

const initials = (name: string) =>
  name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2);

// Each player's best line, the signed-in player first as "You", then closest to done.
// `me` is null for a guest who does not play.
export function WhoIsClose({ progress, me }: { progress: BingoProgress[]; me: BingoProgress | null }) {
  const others = progress
    .filter((p) => p.name !== me?.name)
    .sort((a, b) => b.best - a.best || a.name.localeCompare(b.name));
  const rows = me ? [{ ...me, you: true }, ...others] : others;
  if (rows.length === 0) return null;
  return (
    <section className="mx-1.5 flex flex-col rounded-xl bg-card px-4 py-3.5">
      <h3 className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Who is close</h3>
      <ol aria-label="Who is close">
        {rows.map((p) => {
          const you = 'you' in p;
          return (
            <li key={p.name} className="flex items-center gap-3 border-b border-line py-[9px] last:border-b-0">
              <span
                aria-hidden="true"
                className={`flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${you ? 'bg-primary text-hero-text' : 'bg-line text-text'}`}
              >
                {initials(p.name)}
              </span>
              <p className="flex-1 text-[15px] text-text">{you ? 'You' : p.name}</p>
              <p className={`font-mono text-[13px] font-bold ${p.best >= 4 ? 'text-highlight' : 'text-body'}`}>
                <span className="sr-only">: </span>
                {p.best}/5
              </p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// 1st in the middle and tallest, 2nd on the left, 3rd on the right. In the reading order,
// 1st comes first.
const STEPS = [
  { order: 'order-2', height: 'min-h-28', size: 'text-[26px]' },
  { order: 'order-1', height: 'min-h-[88px]', size: 'text-[22px]' },
  { order: 'order-3', height: 'min-h-[72px]', size: 'text-xl' },
];

// The winners Dorian confirmed so far, with open places shown as "Open". The blackout gets a
// full-width row under the podium once Dorian confirms it.
export function Podium({ winners, blackout }: { winners: BingoWinner[]; blackout: string | null }) {
  return (
    <section aria-live="polite" className="mx-1.5">
      <ol aria-label="Bingo winners" className="grid grid-cols-3 items-end gap-2">
        {STEPS.map((step, i) => {
          const place = i + 1;
          const name = winners.find((w) => w.place === place)?.name;
          const first = place === 1;
          return (
            <li
              key={place}
              className={`${step.order} ${step.height} flex min-w-0 flex-col items-center justify-end gap-1 rounded-t-2xl rounded-b-lg px-1 pb-2.5 ${
                first
                  ? 'bg-card bg-[linear-gradient(180deg,color-mix(in_srgb,var(--color-highlight)_25%,transparent),color-mix(in_srgb,var(--color-highlight)_5%,transparent))] text-highlight shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-highlight)_50%,transparent)]'
                  : 'bg-card text-muted shadow-[0_0_0_1px_var(--color-line)]'
              }`}
            >
              <span className={`${step.size} leading-none font-black font-stretch-condensed`}>{ordinal(place)}</span>
              <span className="sr-only">: </span>
              {/* The name is the news, so it is big and wraps to a second line instead of being cut. */}
              <span className={`w-full text-center leading-tight [overflow-wrap:anywhere] ${name ? 'text-[15px] font-bold text-text' : 'text-[13px]'}`}>
                {name ?? 'Open'}
              </span>
            </li>
          );
        })}
        {blackout && (
          <li className="order-4 col-span-3 flex min-w-0 items-center justify-between gap-3 rounded-lg bg-card px-3.5 py-2.5 text-highlight shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-highlight)_50%,transparent)]">
            <span className="text-xl leading-none font-black font-stretch-condensed uppercase">Blackout</span>
            <span className="sr-only">: </span>
            <span className="min-w-0 text-right text-xl leading-tight font-bold text-text">{blackout}</span>
          </li>
        )}
      </ol>
    </section>
  );
}

// A toast on this phone when Dorian confirms a new win, so guests hear about it without
// scrolling down to the podium. Wins already there when the page loads do not toast. If one
// poll brings several wins, the toast names the last one. `me` is null for a guest who does not play.
export function useWinToasts(winners: BingoWinner[], blackout: string | null, me: string | null) {
  const toast = useToast();
  const seen = useRef<{ places: Set<string>; blackout: string | null } | null>(null);
  useEffect(() => {
    const places = new Set(winners.map((w) => `${w.place}:${w.name}`));
    if (seen.current) {
      const who = (name: string) => (name === me ? 'You' : name);
      const fresh = winners.filter((w) => !seen.current!.places.has(`${w.place}:${w.name}`));
      let message: string | undefined;
      for (const w of fresh) message = `${who(w.name)} got ${ordinal(w.place)}!`;
      if (blackout && blackout !== seen.current.blackout) message = `${who(blackout)} got the blackout!`;
      if (message) toast({ message, at: Date.now() });
    }
    seen.current = { places, blackout };
  }, [winners, blackout, me, toast]);
}

// The view of a guest who does not play: no card, only the winners and who is close, live within ~5 s.
export function BingoWatch({ initial }: { initial: BingoLive }) {
  const { mode, winners, progress, blackout } = useBingoLive(initial);
  useWinToasts(winners, blackout, null);
  return (
    <>
      <BingoTitle />
      <p className="rounded-xl bg-card p-[18px] text-[15px] text-body">
        {mode === 'locked' ? 'Bingo is over. Here are the winners.' : 'You are the main event, not a player. Winners show here.'}
      </p>
      <Podium winners={winners} blackout={blackout} />
      <WhoIsClose progress={progress} me={null} />
    </>
  );
}

// Before Dorian opens bingo: no card, no winners, no "Who is close", so nobody starts early.
export function BingoClosed() {
  useBingoLive(HIDDEN);
  return (
    <>
      <BingoTitle />
      <SoonCard title="Bingo opens at Friday dinner." hint={teaser} />
    </>
  );
}
