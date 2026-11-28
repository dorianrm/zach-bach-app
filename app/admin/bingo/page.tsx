import { Suspense } from 'react';
import { PageShell } from '@/components/PageShell';
import { Tag } from '@/components/Tag';
import { requireAdmin } from '@/lib/auth';
import { bingoTiles } from '@/content/bingo-tiles';
import { cardSquares, TILE_COUNT } from '@/lib/bingo';
import { loadBingoBoard, type BoardRow, type Card } from '@/lib/bingo-card';
import { clearAllBingo, confirmBingoWinner, rejectBingoLine, removeBingoWinner } from './actions';
import { ConfirmAction } from './ConfirmAction';

const ordinal = (place: number) => ['1st', '2nd', '3rd'][place - 1];

export default function AdminBingoPage() {
  return (
    <PageShell active="more">
      <section className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.16em] text-highlight">Bingo admin</h2>
          <a href="/admin" className="text-sm text-link">
            Admin
          </a>
        </div>
        <Suspense fallback={<p className="text-[15px] text-muted">Loading…</p>}>
          <BingoAdmin />
        </Suspense>
      </section>
    </PageShell>
  );
}

async function BingoAdmin() {
  await requireAdmin('/admin/bingo');
  const board = await loadBingoBoard();
  const nextPlace = Math.max(0, ...board.map((p) => p.place ?? 0)) + 1;
  // A line is only a claim. Dorian checks the card with the guest, then confirms or clears it.
  const waits = (p: BoardRow) => nextPlace <= 3 && p.line && !p.place;
  // Lines to check first, then the winners. One list, so a row keeps its message after it moves.
  const rows = [...board].sort((a, b) => Number(waits(b)) - Number(waits(a)));
  const toCheck = rows.filter(waits).length;

  return (
    <>
      <p role="status" aria-label="Lines to check" className="text-[15px] font-semibold text-text">
        {nextPlace > 3
          ? 'All three places are given.'
          : toCheck === 0
            ? 'No lines to check. Reload when someone calls bingo.'
            : `${toCheck} ${toCheck === 1 ? 'line' : 'lines'} to check.`}
      </p>
      <ul aria-label="Players" className="flex flex-col gap-3">
        {rows.map((p) => (
          <li key={p.guestId} className="flex flex-col gap-2 rounded-xl bg-card p-[18px]">
            <div className="flex items-center justify-between gap-3">
              <span className="text-base font-semibold text-text">{p.name}</span>
              {p.place ? (
                <Tag>{ordinal(p.place)}</Tag>
              ) : (
                p.line && <span className="text-sm text-muted">{waits(p) ? 'Check card' : 'Line, no place'}</span>
              )}
            </div>
            <p className="font-mono text-xs font-medium text-muted">
              {p.marked === null ? 'No card yet' : `${p.marked} of ${TILE_COUNT} marked`}
            </p>
            {waits(p) && <CardView name={p.name} card={p.card!} />}
            <ConfirmAction
              summary={`Confirm ${p.name}'s bingo`}
              button={`Yes, give ${p.name} ${ordinal(nextPlace)}`}
              show={waits(p)}
              pendingLabel="Confirming…"
              action={confirmBingoWinner}
              guestId={p.guestId}
            >
              Gives {ordinal(nextPlace)} and the team&apos;s head start. Every phone shows the winner within a few seconds.
            </ConfirmAction>
            <ConfirmAction
              summary={`Not a bingo for ${p.name}`}
              button={`Yes, clear ${p.name}'s card`}
              show={waits(p)}
              pendingLabel="Clearing…"
              action={rejectBingoLine}
              guestId={p.guestId}
            >
              Clears every mark on {p.name}&apos;s card. For one wrong tile, ask {p.name} to unmark it instead.
            </ConfirmAction>
            <ConfirmAction
              summary={`Remove ${p.name}'s win`}
              button={`Yes, remove ${p.place ? ordinal(p.place) : ''}`}
              show={p.place !== null}
              pendingLabel="Removing…"
              action={removeBingoWinner}
              guestId={p.guestId}
            >
              Takes back the place and the team&apos;s points, and clears {p.name}&apos;s marks. The other winners keep
              their places. If no one holds a later place, the next confirm gets this one.
            </ConfirmAction>
          </li>
        ))}
      </ul>

      <ConfirmAction
        summary="Clear all bingo"
        button="Yes, clear every card"
        pendingLabel="Clearing…"
        action={clearAllBingo}
      >
        Deletes every card, place and bingo point. For the reset after testing, before Dec 18. Every guest gets a newly
        shuffled card on their next visit.
      </ConfirmAction>
    </>
  );
}

// The guest's card as Dorian sees it at the table, marked tiles filled in.
function CardView({ name, card }: { name: string; card: Card }) {
  return (
    <ol aria-label={`${name}'s card`} className="-mx-3 grid grid-cols-5 gap-1">
      {cardSquares(card.tileOrder, bingoTiles).map((text, i) => (
        <li
          key={i}
          data-marked={card.marks[i] || undefined}
          className={`flex aspect-square items-center justify-center rounded-lg p-1 text-center text-[11px] leading-[1.15] font-semibold hyphens-auto [overflow-wrap:break-word] ${card.marks[i] ? 'bg-highlight text-on-highlight' : 'bg-bg text-body'}`}
        >
          {text ?? 'FREE'}
        </li>
      ))}
    </ol>
  );
}
