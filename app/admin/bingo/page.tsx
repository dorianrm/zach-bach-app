import { Suspense } from 'react';
import { PageShell } from '@/components/PageShell';
import { Tag } from '@/components/Tag';
import { requireAdmin } from '@/lib/auth';
import { bingoTiles } from '@/content/bingo-tiles';
import { cardSquares, spotCheck, TILE_COUNT } from '@/lib/bingo';
import { bingoOpen, loadBingoBoard, type BoardRow, type Card } from '@/lib/bingo-card';
import {
  clearAllBingo,
  confirmBingoWinner,
  confirmBlackout,
  hideBingo,
  openBingo,
  rejectBingoLine,
  rejectBlackout,
  removeBingoWinner,
  removeBlackout,
} from './actions';
import { ConfirmAction } from './ConfirmAction';

const ordinal = (place: number) => ['1st', '2nd', '3rd'][place - 1];

export default function AdminBingoPage() {
  return (
    <PageShell active="more">
      <section className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.16em] text-muted">Bingo admin</h2>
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
  const [board, open] = await Promise.all([loadBingoBoard(), bingoOpen()]);
  const nextPlace = Math.max(0, ...board.map((p) => p.place ?? 0)) + 1;
  // A line is only a claim. Dorian checks the card with the guest, then confirms or clears it.
  const waits = (p: BoardRow) => nextPlace <= 3 && p.line && !p.place;
  // One blackout only. A full card waits until someone holds it. A line winner can win it too.
  const blackoutGiven = board.some((p) => p.blackout);
  const waitsBlackout = (p: BoardRow) => !blackoutGiven && p.full;
  const checking = (p: BoardRow) => waits(p) || waitsBlackout(p);
  // Cards to check first, then the winners. One list, so a row keeps its message after it moves.
  const rows = [...board].sort((a, b) => Number(checking(b)) - Number(checking(a)));
  const toCheck = rows.filter(waits).length;
  const blackoutsToCheck = rows.filter(waitsBlackout).length;

  return (
    <>
      {/* Like Reveal teams on the crawl: guests see "Bingo opens soon." until this is tapped. */}
      <p className="text-[15px] text-body">
        {open ? 'Bingo is open on every phone.' : 'Bingo is hidden. Guests see "Bingo opens soon."'}
      </p>
      <ConfirmAction
        summary={open ? 'Hide bingo' : 'Open bingo'}
        button={open ? 'Yes, hide from everyone' : 'Yes, open for everyone'}
        pendingLabel={open ? 'Hiding…' : 'Opening…'}
        action={open ? hideBingo : openBingo}
      >
        {open
          ? 'Every phone goes back to "Bingo opens soon." within a few seconds. Cards and marks stay.'
          : 'Every phone shows its card, the winners and who is close within a few seconds.'}
      </ConfirmAction>
      <p role="status" aria-label="Lines to check" className="text-[15px] font-semibold text-text">
        {nextPlace > 3
          ? 'All three places are given.'
          : toCheck === 0
            ? 'No lines to check. Reload when someone calls bingo.'
            : `${toCheck} ${toCheck === 1 ? 'line' : 'lines'} to check.`}
      </p>
      {(blackoutGiven || blackoutsToCheck > 0) && (
        <p role="status" aria-label="Blackouts to check" className="text-[15px] font-semibold text-text">
          {blackoutGiven
            ? 'The blackout is given.'
            : `${blackoutsToCheck} ${blackoutsToCheck === 1 ? 'blackout' : 'blackouts'} to check.`}
        </p>
      )}
      <ul aria-label="Players" className="flex flex-col gap-3">
        {rows.map((p) => (
          <li key={p.guestId} className="flex flex-col gap-2 rounded-xl bg-card p-[18px]">
            <div className="flex items-center justify-between gap-3">
              <span className="text-base font-semibold text-text">{p.name}</span>
              <span className="flex items-center gap-2">
                {p.place ? (
                  <Tag>{ordinal(p.place)}</Tag>
                ) : (
                  p.line && <span className="text-sm text-muted">{waits(p) ? 'Check card' : 'Line, no place'}</span>
                )}
                {p.blackout ? (
                  <Tag>Blackout</Tag>
                ) : (
                  waitsBlackout(p) && <span className="text-sm text-muted">Check blackout</span>
                )}
              </span>
            </div>
            <p className="font-mono text-xs font-medium text-muted">
              {p.marked === null ? 'No card yet' : `${p.marked} of ${TILE_COUNT} marked`}
            </p>
            {checking(p) && (
              <CardView name={p.name} card={p.card!} check={waitsBlackout(p) ? spotCheck(p.card!.marks) : []} />
            )}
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
            <ConfirmAction
              summary={`Confirm ${p.name}'s blackout`}
              button={`Yes, give ${p.name} the blackout`}
              show={waitsBlackout(p)}
              pendingLabel="Confirming…"
              action={confirmBlackout}
              guestId={p.guestId}
            >
              Check the 3 outlined tiles with their witnesses first. Gives the one blackout and +3 for the team. Every
              phone shows it within a few seconds.
            </ConfirmAction>
            <ConfirmAction
              summary={`Not a blackout for ${p.name}`}
              button={`Yes, clear ${p.name}'s card`}
              show={waitsBlackout(p)}
              pendingLabel="Clearing…"
              action={rejectBlackout}
              guestId={p.guestId}
            >
              Clears every mark on {p.name}&apos;s card. A line place stays. For one wrong tile, ask {p.name} to unmark
              it instead.
            </ConfirmAction>
            <ConfirmAction
              summary={`Remove ${p.name}'s blackout`}
              button="Yes, remove the blackout"
              show={p.blackout}
              pendingLabel="Removing…"
              action={removeBlackout}
              guestId={p.guestId}
            >
              Takes back the blackout and its +3, and clears {p.name}&apos;s marks. A line place stays. The next full
              card can win the blackout.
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
        Deletes every card, place, blackout and bingo point, and hides bingo again. For the reset after testing, before Dec 18. Every guest gets a newly
        shuffled card on their next visit.
      </ConfirmAction>
    </>
  );
}

// The guest's card as Dorian sees it at the table, marked tiles filled in. For a blackout,
// `check` holds the 3 tiles to check with their witnesses: outlined, and listed below the card.
function CardView({ name, card, check }: { name: string; card: Card; check: number[] }) {
  const squares = cardSquares(card.tileOrder, bingoTiles);
  return (
    <>
      <ol aria-label={`${name}'s card`} className="-mx-3 grid grid-cols-5 gap-1">
        {squares.map((text, i) => (
          <li
            key={i}
            data-marked={card.marks[i] || undefined}
            data-check={check.includes(i) || undefined}
            className={`relative flex aspect-square items-center justify-center rounded-lg p-1 text-center text-[11px] leading-[1.15] font-semibold hyphens-auto [overflow-wrap:break-word] ${card.marks[i] ? 'bg-highlight text-on-highlight' : 'bg-bg text-body'} ${check.includes(i) ? 'outline-3 outline-offset-1 outline-link' : ''}`}
          >
            {text ?? (
              <>
                {/* The same face as the guest card. Plain <img>, for the reason in BingoCard.tsx. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/bingo-free.png" alt="" className="absolute inset-0 size-full object-contain p-1" />
                <span className="absolute bottom-0.5 rounded-full bg-on-highlight px-1 text-[9px] font-bold uppercase text-highlight">
                  Free
                </span>
              </>
            )}
          </li>
        ))}
      </ol>
      {check.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="text-sm font-semibold text-text">Check these with their witnesses:</p>
          <ol aria-label={`Tiles to check on ${name}'s card`} className="list-decimal pl-5 text-sm text-body">
            {check.map((i) => (
              <li key={i}>{squares[i]}</li>
            ))}
          </ol>
        </div>
      )}
    </>
  );
}
