import { Suspense } from 'react';
import { PageShell } from '@/components/PageShell';
import { ToastProvider } from '@/components/Toast';
import { bingoTiles, zachTiles } from '@/content/bingo-tiles';
import { requireGuest } from '@/lib/auth';
import { keepGroomOut } from '@/lib/groom';
import { cardSquares, hasLine } from '@/lib/bingo';
import { adminPageFor } from '@/lib/organizer';
import { bingoMode, cardFor, loadBingoBlackout, loadBingoProgress, loadBingoWinners } from '@/lib/bingo-card';
import { BingoCard } from './BingoCard';
import { BingoClosed, BingoTitle } from './WinnersBanner';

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
  const [me, mode] = await Promise.all([requireGuest('/bingo'), bingoMode()]);
  await keepGroomOut(me);
  // Before Dorian opens bingo: no card is made, so no one sees their tiles early.
  const admin = adminPageFor('bingo', me.isAdmin);
  if (mode === 'hidden') return <BingoClosed admin={admin} />;
  // All at once. On a first visit the card is new, so "Who is close" is read again after it,
  // and the new player counts right away.
  const [{ card, created }, winners, firstProgress, blackout] = await Promise.all([
    cardFor(me.id),
    loadBingoWinners(),
    loadBingoProgress(),
    loadBingoBlackout(),
  ]);
  const progress = created ? await loadBingoProgress() : firstProgress;
  return (
    <BingoCard
      name={me.name}
      squares={cardSquares(card.tileOrder, me.isGroom ? zachTiles : bingoTiles)}
      initialMarks={card.marks}
      initialLine={hasLine(card.marks)}
      initial={{ mode, winners, progress, blackout }}
      admin={admin}
    />
  );
}
