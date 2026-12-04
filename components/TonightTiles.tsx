import Link from 'next/link';
import type { Tonight } from '@/lib/tonight';

const ordinal = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;
const RING = 2 * Math.PI * 32; // Circumference of the bingo ring.

const card = 'rounded-xl bg-card p-4 text-text no-underline';
const tile = `flex flex-col gap-2.5 ${card}`;
const label = 'text-[11px] font-semibold uppercase tracking-[0.14em] text-muted';

// The live tiles on Plan: your team, your bingo card, the newest photo. `tonight` is null for
// a visitor who has not signed in, who gets one tile that asks them to. A team or bingo tile
// alone in its row takes the full width, so the row has no gap.
export function TonightTiles({ tonight }: { tonight: Tonight | null }) {
  if (!tonight) {
    return (
      <Link href="/join?next=%2F" className={`${tile} items-start`}>
        <span className={label}>Your weekend</span>
        <span className="text-[15px] font-semibold">Sign in to see your team, your bingo card and the latest photos.</span>
      </Link>
    );
  }
  const { squad, bingo, photo, photosOpen } = tonight;
  const half = squad && bingo ? '' : 'col-span-2';
  // Bingo alone in its row: ring on the left, label and progress beside it, so the wide tile
  // has no empty half.
  const wideBingo = !squad;
  return (
    <div className="grid grid-cols-2 gap-3">
      {squad && (
        <Link
          href="/crawl"
          aria-label={`${squad.name}: ${squad.final ? 'finished ' : ''}${ordinal(squad.place)} with ${squad.total} points`}
          className={`${tile} ${half}`}
        >
          <span className={`${label} flex items-center gap-1.5`}>
            <span aria-hidden="true" className="size-2 rounded-full" style={{ background: squad.color }} />
            Your team{squad.final && ' · Final'}
          </span>
          <span className="flex items-baseline gap-1.5">
            <span className="text-[44px] leading-[0.9] font-bold font-stretch-condensed">{ordinal(squad.place)}</span>
            <span className="text-[13px] text-body">{squad.total} pts</span>
          </span>
          <span aria-hidden="true" className="flex flex-col gap-1">
            {squad.bars.map((b, i) => (
              <span key={i} className="h-1.5 rounded-full" style={{ width: `${Math.max(4, b.pct)}%`, background: b.color }} />
            ))}
          </span>
        </Link>
      )}
      {bingo && (
        <Link
          href="/bingo"
          aria-label={`Bingo: best line ${bingo.best} of 5`}
          className={
            wideBingo
              ? `${card} col-span-2 grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-1`
              : `${tile} items-start`
          }
        >
          <span className={`${label} ${wideBingo ? 'col-start-2 row-start-1 self-end' : ''}`}>Bingo</span>
          <span aria-hidden="true" className={`relative size-[78px] ${wideBingo ? 'col-start-1 row-span-2 row-start-1' : ''}`}>
            <svg viewBox="0 0 78 78" className="size-full -rotate-90">
              <circle cx="39" cy="39" r="32" fill="none" className="stroke-line" strokeWidth="8" />
              <circle
                cx="39"
                cy="39"
                r="32"
                fill="none"
                className="stroke-highlight"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={`${(bingo.best / 5) * RING} ${RING}`}
              />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-[22px] font-bold font-stretch-condensed">
              {bingo.best}/5
            </span>
          </span>
          <span className={`text-[13px] font-bold text-highlight ${wideBingo ? 'col-start-2 row-start-2 self-start' : ''}`}>
            {bingo.best >= 5
              ? 'Bingo!'
              : bingo.over
                ? 'Bingo is over'
                : bingo.best === 4
                  ? '1 away from bingo'
                  : `${5 - bingo.best} to go`}
          </span>
        </Link>
      )}
      {photo ? (
        <Link
          href="/photos"
          className="relative col-span-2 flex min-h-[170px] items-end overflow-hidden rounded-xl bg-card text-hero-text no-underline"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo.url} alt="" className="absolute inset-0 size-full object-cover" />
          <span className="relative flex w-full items-end justify-between gap-3 bg-[linear-gradient(180deg,transparent,color-mix(in_srgb,var(--color-bar)_85%,transparent))] px-4 pt-10 pb-3.5">
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="truncate text-[15px] font-bold">{photo.caption ?? 'Latest photo'}</span>
              <span className="text-xs text-hero-muted">{photo.by}</span>
            </span>
            <span className="shrink-0 rounded-full bg-hero-text/20 px-2.5 py-1 font-mono text-xs">
              {photo.count} {photo.count === 1 ? 'photo' : 'photos'}
            </span>
          </span>
        </Link>
      ) : (
        <Link href="/photos" className={`${tile} col-span-2`}>
          <span className={label}>Photos</span>
          <span className="text-[15px] font-semibold">{photosOpen ? 'No photos yet. Add the first one.' : 'Photos open soon.'}</span>
        </Link>
      )}
    </div>
  );
}
