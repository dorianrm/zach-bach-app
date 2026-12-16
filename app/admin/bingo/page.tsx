import { Suspense } from 'react';
import { AdminGroup, GuestsSee } from '@/components/AdminGroup';
import { ModeSwitch } from '@/components/ModeSwitch';
import { PageShell } from '@/components/PageShell';
import { Tag } from '@/components/Tag';
import { requireAdmin } from '@/lib/auth';
import { bingoTiles, zachTiles } from '@/content/bingo-tiles';
import { cardSquares, TILE_COUNT, type BingoMode } from '@/lib/bingo';
import { finishedLines } from '@/lib/bingo-lines';
import { ordinal } from '@/lib/ordinal';
import { bingoMode, loadBingoBoard, type BoardRow, type Card } from '@/lib/bingo-card';
import {
  changeBingoPlace,
  clearAllBingo,
  confirmBingoWinner,
  confirmBlackout,
  rejectBingoLine,
  rejectBlackout,
  setBingoMode,
} from './actions';
import { ConfirmAction } from './ConfirmAction';
import { PlacePicker } from './PlacePicker';

// The guest's first finished line, outlined on the card so Dorian finds it at a glance.
const lineToCheck = (marks: boolean[]) => finishedLines(marks)[0] ?? [];

// One tap each: Hidden and Open undo each other, and Locked keeps every card as it is.
const modes: { value: BingoMode; label: string; detail: string }[] = [
  { value: 'hidden', label: 'Hidden', detail: 'Bingo is hidden. Guests see "Bingo opens at Friday dinner."' },
  { value: 'open', label: 'Open', detail: 'Bingo is open. Guests mark their cards.' },
  { value: 'locked', label: 'Locked', detail: 'Bingo is locked. Cards and winners stay up, no marks change.' },
];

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
  const [board, mode] = await Promise.all([loadBingoBoard(), bingoMode()]);
  // Who holds each place. Confirm gives the lowest free one (places can be given by hand).
  const holders = new Map(board.flatMap((p) => (p.place ? [[p.place, p.name] as const] : [])));
  const nextPlace = [1, 2, 3].find((n) => !holders.has(n));
  // A line is only a claim. Dorian checks the card with the guest, then confirms or clears it.
  const waits = (p: BoardRow) => nextPlace !== undefined && p.line && !p.place;
  // One blackout only. A full card waits until someone holds it. A line winner can win it too.
  const blackoutHolder = board.find((p) => p.blackout)?.name;
  const blackoutGiven = blackoutHolder !== undefined;
  const waitsBlackout = (p: BoardRow) => !blackoutGiven && p.full;
  const checking = (p: BoardRow) => waits(p) || waitsBlackout(p);
  // When the guest called the check that waits: the earlier of the line and the full card.
  // A card with no time (written straight to the database) goes after the timed ones.
  const calledAt = (p: BoardRow) =>
    Math.min(
      waits(p) && p.lineAt ? Date.parse(p.lineAt) : Infinity,
      waitsBlackout(p) && p.fullAt ? Date.parse(p.fullAt) : Infinity,
    );
  const byCall = (a: BoardRow, b: BoardRow) => {
    const [x, y] = [calledAt(a), calledAt(b)];
    return x === y ? 0 : x < y ? -1 : 1;
  };
  // Cards to check first, in the order guests called bingo, then the winners. One list, so a
  // row keeps its message after it moves.
  const rows = [...board].sort(
    (a, b) => Number(checking(b)) - Number(checking(a)) || (checking(a) ? byCall(a, b) : 0),
  );
  const toCheck = rows.filter(waits).length;
  const blackoutsToCheck = rows.filter(waitsBlackout).length;

  return (
    <>
      <GuestsSee>
        <ModeSwitch label="Bingo switch" choices={modes} current={mode} action={setBingoMode} />
      </GuestsSee>

      <AdminGroup title="Check cards">
        <p role="status" aria-label="Lines to check" className="text-[15px] text-body">
          {nextPlace === undefined
            ? 'All three places are given.'
            : toCheck === 0
              ? 'No lines to check. Reload when someone calls bingo.'
              : `${toCheck} ${toCheck === 1 ? 'line' : 'lines'} to check.`}
        </p>
        {(blackoutGiven || blackoutsToCheck > 0) && (
          <p role="status" aria-label="Blackouts to check" className="text-[15px] text-body">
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
                  ) : waits(p) ? (
                    <Tag outline>Check line</Tag>
                  ) : (
                    p.line && <span className="text-sm text-muted">Line, no place</span>
                  )}
                  {p.blackout ? <Tag>Blackout</Tag> : waitsBlackout(p) && <Tag outline>Check blackout</Tag>}
                </span>
              </div>
              <p className="font-mono text-xs font-medium text-muted">
                {p.marked === null ? 'No card yet' : `${p.marked} of ${TILE_COUNT} marked`}
              </p>
              {checking(p) && (
                <CardView name={p.name} isGroom={p.isGroom} card={p.card!} line={waits(p) ? lineToCheck(p.card!.marks) : []} />
              )}
              <ConfirmAction
                summary="Confirm bingo"
                look="primary"
                button={`Yes, give ${p.name} ${nextPlace ? ordinal(nextPlace) : ''}`}
                show={waits(p)}
                pendingLabel="Confirming…"
                action={confirmBingoWinner}
                guestId={p.guestId}
              >
                Gives {nextPlace && ordinal(nextPlace)} and the team&apos;s head start. Every phone shows the winner within a few seconds.
              </ConfirmAction>
              <ConfirmAction
                summary="Not a bingo"
                danger
                look="secondary"
                button={`Yes, clear ${p.name}'s card`}
                show={waits(p)}
                pendingLabel="Clearing…"
                action={rejectBingoLine}
                guestId={p.guestId}
              >
                Clears every mark on {p.name}&apos;s card. For one wrong tile, ask {p.name} to unmark it instead.
              </ConfirmAction>
              <ConfirmAction
                summary="Confirm blackout"
                look="primary"
                button={`Yes, give ${p.name} the blackout`}
                show={waitsBlackout(p)}
                pendingLabel="Confirming…"
                action={confirmBlackout}
                guestId={p.guestId}
              >
                Check the full card first. Gives the one blackout and +3 for the team. Every phone shows it within a few
                seconds.
              </ConfirmAction>
              <ConfirmAction
                summary="Not a blackout"
                danger
                look="secondary"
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
                summary="Change place"
                button="Save"
                pendingLabel="Saving…"
                action={changeBingoPlace}
                guestId={p.guestId}
                fields={
                  <PlacePicker
                    key={`${p.place}-${p.blackout}`}
                    name={p.name}
                    place={p.place}
                    blackout={p.blackout}
                    holders={Object.fromEntries(holders)}
                    blackoutHolder={blackoutHolder === p.name ? undefined : blackoutHolder}
                  />
                }
              >
                For a check done off the app, such as a dead phone or a paper card, or to fix a mistake.
              </ConfirmAction>
            </li>
          ))}
        </ul>
      </AdminGroup>

      <AdminGroup title="Reset">
        <ConfirmAction
          summary="Clear all bingo"
          danger
          button="Yes, clear every card"
          pendingLabel="Clearing…"
          action={clearAllBingo}
        >
          Deletes every card, place, blackout and bingo point, and hides bingo again. For the reset after testing, before Dec 18. Every guest gets a newly
          shuffled card on their next visit.
        </ConfirmAction>
      </AdminGroup>
    </>
  );
}

// The guest's card as Dorian sees it at the table, marked tiles filled in, and the line to
// check outlined.
function CardView({ name, isGroom, card, line }: { name: string; isGroom: boolean; card: Card; line: number[] }) {
  const squares = cardSquares(card.tileOrder, isGroom ? zachTiles : bingoTiles);
  return (
    <ol aria-label={`${name}'s card`} className="-mx-3 grid grid-cols-5 gap-1">
      {squares.map((text, i) => (
        <li
          key={i}
          data-marked={card.marks[i] || undefined}
          data-line={line.includes(i) || undefined}
          className={`relative flex aspect-square items-center justify-center rounded-lg p-1 text-center text-[11px] leading-[1.15] font-semibold hyphens-auto [overflow-wrap:break-word] ${card.marks[i] ? 'bg-highlight text-on-highlight' : 'bg-bg text-body'} ${line.includes(i) ? 'outline-3 outline-offset-1 outline-link' : ''}`}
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
  );
}
