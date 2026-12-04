import { Suspense } from 'react';
import { PageShell } from '@/components/PageShell';
import { ToastProvider } from '@/components/Toast';
import { bingoTiles, zachTiles } from '@/content/bingo-tiles';
import { requireGuest } from '@/lib/auth';
import { cardSquares, hasLine } from '@/lib/bingo';
import { bingoMode, getOrCreateCard, loadBingoBlackout, loadBingoProgress, loadBingoWinners } from '@/lib/bingo-card';
import { BingoCard } from './BingoCard';
import { BingoClosed, BingoTitle, BingoWatch } from './WinnersBanner';

export default function BingoPage() {
  return (
    <PageShell active="bingo">
      {/* Win toasts (useWinToasts) need the provider. */}
      <ToastProvider>
        <section className="flex flex-col gap-4">
          <Suspense
            fallback={
              <>
                <BingoTitle />
                <p className="text-[15px] text-muted">Loading…</p>
              </>
            }
          >
            <BingoContent />
          </Suspense>
        </section>
      </ToastProvider>
    </PageShell>
  );
}

async function BingoContent() {
  const me = await requireGuest('/bingo');
  // Before Dorian opens bingo: no card is made, so no one sees their tiles early.
  const mode = await bingoMode();
  if (mode === 'hidden') return <BingoClosed />;
  // A guest who does not play sees the winners and who is close only.
  if (!me.playsBingo) {
    const [winners, progress, blackout] = await Promise.all([loadBingoWinners(), loadBingoProgress(), loadBingoBlackout()]);
    return <BingoWatch initial={{ mode, winners, progress, blackout }} />;
  }
  // The card first, so a first visit counts in "Who is close" right away.
  const card = await getOrCreateCard(me.id);
  const [winners, progress, blackout] = await Promise.all([loadBingoWinners(), loadBingoProgress(), loadBingoBlackout()]);
  return (
    <BingoCard
      name={me.name}
      squares={cardSquares(card.tileOrder, me.isGroom ? zachTiles : bingoTiles)}
      initialMarks={card.marks}
      initialLine={hasLine(card.marks)}
      initial={{ mode, winners, progress, blackout }}
    />
  );
}
