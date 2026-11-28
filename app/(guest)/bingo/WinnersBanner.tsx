'use client';

import { Banner } from '@/components/Banner';
import type { BingoWinner } from '@/lib/bingo-card';
import { usePolled } from '@/lib/poll';

export const ordinal = (place: number) => ['1st', '2nd', '3rd'][place - 1];

// The winners Dorian confirmed so far.
export function WinnersList({ winners }: { winners: BingoWinner[] }) {
  if (winners.length === 0) return null;
  return (
    <Banner>
      <p>Bingo winners</p>
      <ol aria-label="Bingo winners" className="font-normal">
        {winners.map((w) => (
          <li key={w.place}>
            {ordinal(w.place)}: {w.name}
          </li>
        ))}
      </ol>
    </Banner>
  );
}

// 1st, 2nd and 3rd on every phone, within ~5 s of each confirmed win.
export function WinnersBanner({ initial }: { initial: BingoWinner[] }) {
  const { bingoWinners } = usePolled('/api/state', { bingoWinners: initial });
  return <WinnersList winners={bingoWinners} />;
}
