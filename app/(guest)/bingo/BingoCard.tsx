'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { Confetti, confettiPieces, type ConfettiPiece } from '@/components/Confetti';
import { bestLine, finishedLines, finishingSquares, hasBlackout } from '@/lib/bingo-lines';
import { ordinal } from '@/lib/ordinal';
import type { OrganizerPage } from '@/lib/organizer';
import { setMark } from './actions';
import { BingoTitle, Podium, useBingoLive, useWinToasts, WhoIsClose, type BingoLive } from './WinnersBanner';

type Props = {
  name: string;
  squares: (string | null)[];
  initialMarks: boolean[];
  initialLine: boolean;
  initial: BingoLive;
  admin?: OrganizerPage; // The organizer's shortcut to Bingo admin, beside the title.
};

// A dauber stamp is a slight oval that leans a little, each square its own way. Fixed per position, so it never
// moves between renders.
const lean = (position: number) => ((position * 37) % 30) - 15;

// `squares` holds tile text by position, null for the free center.
export function BingoCard({ name, squares, initialMarks, initialLine, initial, admin }: Props) {
  const [marks, setMarks] = useState(initialMarks);
  const [line, setLine] = useState(initialLine);
  // A reload from the server (router.refresh() below) brings new marks: they replace the card.
  const [shown, setShown] = useState(initialMarks);
  if (initialMarks !== shown) {
    setShown(initialMarks);
    setMarks(initialMarks);
    setLine(initialLine);
  }
  const [failed, setFailed] = useState(false);
  // Tiles tapped on this visit turn over. Tiles marked before stay still on load.
  const [tapped, setTapped] = useState<ReadonlySet<number>>(new Set());
  const [burst, setBurst] = useState<ConfettiPiece[] | null>(null);
  const endBurst = useCallback(() => setBurst(null), []);
  // One poll for the podium, "Who is close" and this guest's place, so a confirm on
  // /admin/bingo shows up here within ~5 s. Guest names are unique. The place stays even if
  // the line is unmarked.
  const { mode, winners, progress, blackout } = useBingoLive(initial);
  // Dorian locked bingo: the card stays up as it was, but no square can change.
  const locked = mode === 'locked';
  useWinToasts(winners, blackout, name);
  const place = winners.find((w) => w.name === name)?.place;
  // All three held, not just 3rd: Dorian can give 3rd by hand, or take back 1st, while a
  // lower place is still free.
  const placesTaken = winners.length >= 3;
  // Taps that the server has not answered yet. Server actions run one at a time, so an
  // early answer does not know about later taps. Only the last answer replaces the card.
  const pending = useRef(0);

  // Dorian can clear this card ("Not a bingo", "Not a blackout", a removed place). The poll
  // holds no marks, only each player's best line. A best line below this card's means the card
  // on the server has fewer marks: load the page again to get them. Not while a tap is saving.
  // A poll copy a moment older than the last tap can also trigger it, which only reloads the
  // same marks.
  const router = useRouter();
  const checkCleared = useEffectEvent((serverBest: number | undefined) => {
    if (serverBest !== undefined && pending.current === 0 && serverBest < bestLine(marks)) router.refresh();
  });
  useEffect(() => checkCleared(progress.find((p) => p.name === name)?.best), [progress, name]);

  async function tap(position: number) {
    if (locked) return;
    const marked = !marks[position];
    const next = marks.map((v, i) => (i === position ? marked : v));
    // Confetti when this tap finishes a new line. Not with Reduce Motion on.
    const newLine = finishedLines(next).length > finishedLines(marks).length;
    if (newLine && !matchMedia('(prefers-reduced-motion: reduce)').matches) setBurst(confettiPieces());
    setTapped((t) => new Set(t).add(position));
    setMarks((m) => m.map((v, i) => (i === position ? marked : v)));
    setFailed(false);
    pending.current++;
    try {
      const saved = await setMark(position, marked);
      if (--pending.current === 0) {
        setMarks(saved.marks);
        setLine(saved.line);
      }
    } catch {
      pending.current--;
      // Undo the tap on screen, so the card never shows a mark the server did not save.
      setMarks((m) => m.map((v, i) => (i === position ? !marked : v)));
      setFailed(true);
    }
  }

  // Squares in a finished line glow. Before the first line, the squares that would finish one
  // get a dashed outline, and the title says "1 away!".
  const lit = new Set(finishedLines(marks).flat());
  // Not once bingo is locked: no tap can finish a line then.
  const near = new Set(lit.size === 0 && !locked ? finishingSquares(marks) : []);

  return (
    <>
      {burst && <Confetti pieces={burst} onDone={endBurst} />}
      <BingoTitle oneAway={near.size > 0} admin={admin} />
      {/* Above the card, so the tab bar never covers it. */}
      {locked && (
        <p role="status" className="rounded-xl bg-card p-[18px] text-[15px] font-semibold text-text">
          Bingo is over. Cards are locked.
        </p>
      )}
      {place ? (
        <p role="status" className="text-base font-semibold text-highlight">
          Bingo! You got {ordinal(place)}.
        </p>
      ) : (
        line && (
          <p role="status" className="text-base font-semibold text-text">
            {placesTaken ? 'Bingo! The three places were already taken.' : 'Bingo! Find Dorian to check your card.'}
          </p>
        )
      )}
      {blackout === name ? (
        <p role="status" className="text-base font-semibold text-highlight">
          Blackout! You got the blackout.
        </p>
      ) : (
        hasBlackout(marks) && (
          <p role="status" className="text-base font-semibold text-text">
            {blackout ? 'Blackout! Someone already got the blackout.' : 'Blackout! Find Dorian to check your card.'}
          </p>
        )
      )}
      {/* Wider than the page padding, so long tiles get room on a small phone. */}
      <ol aria-label="Your bingo card" className="-mx-3 grid grid-cols-5 gap-[5px] rounded-xl bg-card p-2">
        {squares.map((text, i) => {
          const on = marks[i];
          const flip = tapped.has(i) ? (on ? 'animate-flip-on' : 'animate-flip-off') : '';
          const base = `relative flex aspect-square w-full items-center justify-center rounded-[12px] p-[3px] text-center ${lit.has(i) ? 'glow' : ''}`;
          const look = on
            ? 'bg-line text-on-highlight'
            : near.has(i)
              ? 'bg-highlight/8 text-highlight ring-2 ring-inset ring-highlight/85 outline-1 outline-dashed -outline-offset-[6px] outline-highlight/90'
              : 'bg-bg text-body';
          const stamp = on && (
            <span
              aria-hidden="true"
              data-stamp
              style={{ rotate: `${lean(i)}deg` }}
              className="absolute inset-x-0 inset-y-[3px] rounded-full bg-[radial-gradient(circle_at_40%_35%,color-mix(in_srgb,var(--color-highlight)_60%,var(--color-text)),var(--color-highlight)_55%,color-mix(in_srgb,var(--color-highlight)_88%,var(--color-on-highlight)))] opacity-95"
            />
          );
          return (
            <li key={i}>
              {text === null ? (
                <div className={`${base} ${look} text-[9px] font-bold uppercase`}>
                  {stamp}
                  {/* Plain <img>: proxy.ts does not gate /_next/image, so next/image would serve the
                      face to anyone with the link. /bingo-free.png itself sits behind the event cookie. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/bingo-free.png" alt="" className="relative size-full object-contain" />
                  <span className="absolute bottom-[3px] rounded-full bg-on-highlight px-1.5 text-highlight">Free</span>
                </div>
              ) : (
                <button
                  type="button"
                  aria-pressed={on}
                  disabled={locked}
                  data-near={near.has(i) || undefined}
                  onClick={() => tap(i)}
                  className={`${base} ${look} ${flip} text-[10.5px] leading-[1.15] font-bold [overflow-wrap:break-word] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-0 focus-visible:outline-link`}
                >
                  {stamp}
                  <span className="relative min-w-0">{text}</span>
                </button>
              )}
            </li>
          );
        })}
      </ol>
      {!locked && (
        <p className="-mt-1.5 mx-1 text-xs text-muted">
          Tap a square to mark the task completed. The first 3 bingos earn points for your team in the bar crawl, and a
          blackout earns big points.
        </p>
      )}
      {failed && (
        <p role="alert" className="text-sm font-semibold text-highlight">
          Not saved. Check your signal and tap again.
        </p>
      )}
      <Podium winners={winners} blackout={blackout} />
      <WhoIsClose progress={progress} me={{ name, best: bestLine(marks) }} />
    </>
  );
}
