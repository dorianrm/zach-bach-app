'use client';

import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Confetti, confettiPieces, type ConfettiPiece } from '@/components/Confetti';
import type { BingoWinner } from '@/lib/bingo-card';
import { finishedLines } from '@/lib/bingo-lines';
import { usePolled } from '@/lib/poll';
import { setMark } from './actions';
import { ordinal, WinnersList } from './WinnersBanner';

type Props = {
  name: string;
  squares: (string | null)[];
  initialMarks: boolean[];
  initialLine: boolean;
  initialWinners: BingoWinner[];
  children: ReactNode;
};

// `squares` holds tile text by position, null for the free center. `children` sits between
// the winners and the card.
export function BingoCard({ name, squares, initialMarks, initialLine, initialWinners, children }: Props) {
  const [marks, setMarks] = useState(initialMarks);
  const [line, setLine] = useState(initialLine);
  const [failed, setFailed] = useState(false);
  // Tiles tapped on this visit turn over. Tiles marked before stay still on load.
  const [tapped, setTapped] = useState<ReadonlySet<number>>(new Set());
  const [burst, setBurst] = useState<ConfettiPiece[] | null>(null);
  const endBurst = useCallback(() => setBurst(null), []);
  // One poll for the banner and this guest's place, so a confirm on /admin/bingo shows up
  // here within ~5 s. Guest names are unique. The place stays even if the line is unmarked.
  const { bingoWinners } = usePolled('/api/state', { bingoWinners: initialWinners });
  const place = bingoWinners.find((w) => w.name === name)?.place;
  const placesTaken = Math.max(0, ...bingoWinners.map((w) => w.place)) >= 3;
  // Taps that the server has not answered yet. Server actions run one at a time, so an
  // early answer does not know about later taps. Only the last answer replaces the card.
  const pending = useRef(0);

  async function tap(position: number) {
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

  // Squares in a finished line glow.
  const lit = new Set(finishedLines(marks).flat());

  return (
    <>
      {burst && <Confetti pieces={burst} onDone={endBurst} />}
      <WinnersList winners={bingoWinners} />
      {children}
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
      {/* Wider than the page padding, so long tiles get room on a small phone. */}
      <ol aria-label="Your bingo card" className="-mx-3 grid grid-cols-5 gap-1">
        {squares.map((text, i) => {
          const on = marks[i];
          const flip = tapped.has(i) ? (on ? 'animate-flip-on' : 'animate-flip-off') : '';
          const base = `flex aspect-square w-full items-center justify-center rounded-lg p-1 text-center ${lit.has(i) ? 'glow' : ''}`;
          const look = on ? 'bg-highlight text-on-highlight' : 'bg-card text-body';
          return (
            <li key={i}>
              {text === null ? (
                <div className={`${base} ${look} text-sm font-bold uppercase`}>Free</div>
              ) : (
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => tap(i)}
                  className={`${base} ${look} ${flip} text-[11px] leading-[1.15] font-semibold hyphens-auto [overflow-wrap:break-word] focus-visible:outline-2 focus-visible:outline-link`}
                >
                  {text}
                </button>
              )}
            </li>
          );
        })}
      </ol>
      {failed && (
        <p role="alert" className="text-sm font-semibold text-highlight">
          Not saved. Check your signal and tap again.
        </p>
      )}
    </>
  );
}
