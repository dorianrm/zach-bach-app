import { Suspense } from 'react';
import { AdminGroup, GuestsSee } from '@/components/AdminGroup';
import { ModeSwitch } from '@/components/ModeSwitch';
import { PageShell } from '@/components/PageShell';
import { Tag } from '@/components/Tag';
import { requireAdmin } from '@/lib/auth';
import { bingoTiles } from '@/content/bingo-tiles';
import { cardSquares, spotCheck, TILE_COUNT, type BingoMode } from '@/lib/bingo';
import { bingoMode, loadBingoBoard, type BoardRow, type Card } from '@/lib/bingo-card';
import {
  assignBingoPlace,
  assignBlackout,
  clearAllBingo,
  confirmBingoWinner,
  confirmBlackout,
  rejectBingoLine,
  rejectBlackout,
  removeBingoWinner,
  removeBlackout,
  setBingoMode,
} from './actions';
import { ConfirmAction } from './ConfirmAction';

const ordinal = (place: number) => ['1st', '2nd', '3rd'][place - 1];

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
                button={`Yes, give ${p.name} ${nextPlace ? ordinal(nextPlace) : ''}`}
                show={waits(p)}
                pendingLabel="Confirming…"
                action={confirmBingoWinner}
                guestId={p.guestId}
              >
                Gives {nextPlace && ordinal(nextPlace)} and the team&apos;s head start. Every phone shows the winner within a few seconds.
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
                their places. The next confirm gets the lowest free place.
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
              <ConfirmAction
                summary={`Give ${p.name} a place by hand`}
                button="Yes, give this place"
                pendingLabel="Giving…"
                action={assignBingoPlace}
                guestId={p.guestId}
                fields={
                  <fieldset className="flex flex-col gap-1">
                    <legend className="sr-only">Place for {p.name}</legend>
                    {[1, 2, 3]
                      .filter((n) => n !== p.place)
                      .map((n) => (
                        <label key={n} className="flex min-h-11 items-center gap-3 text-[15px] text-text">
                          <input type="radio" name="place" value={n} required className="size-5 accent-link" />
                          {ordinal(n)}
                          <span className="text-muted">{holders.has(n) ? `now ${holders.get(n)}` : 'free'}</span>
                        </label>
                      ))}
                  </fieldset>
                }
              >
                For a line checked off the app, such as a dead phone or a paper card. Gives the place and the team&apos;s
                head start. If someone holds it, they lose it and its points, and keep their card.
              </ConfirmAction>
              <ConfirmAction
                summary={`Give ${p.name} the blackout by hand`}
                button="Yes, give the blackout"
                show={!p.blackout}
                pendingLabel="Giving…"
                action={assignBlackout}
                guestId={p.guestId}
              >
                Gives the one blackout and +3 for the team, with or without a full card.
                {blackoutHolder && ` ${blackoutHolder} loses it and its +3, and keeps their card.`}
              </ConfirmAction>
            </li>
          ))}
        </ul>
      </AdminGroup>

      <AdminGroup title="Reset">
        <ConfirmAction
          summary="Clear all bingo"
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
