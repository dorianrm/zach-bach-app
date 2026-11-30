'use client';

import { startTransition, useState, useTransition, ViewTransition, type ReactNode, type UIEvent } from 'react';
import { Button } from '@/components/Button';
import { Tag } from '@/components/Tag';
import { deletePhoto, setHidden, setTag } from './actions';

export type GalleryPhoto = {
  id: string;
  thumbUrl: string;
  fullUrl: string;
  caption: string | null;
  by: string;
  tag: string | null;
  hidden: boolean;
  mine: boolean;
  age: string; // "5 min", for the newest card
  recent: boolean; // From the last hour: also shows as a card
};

// Photos from the last hour are big cards that swipe sideways, at most this many.
const LATEST = 4;
// Mixed heights on the wall, by place in each column. Thumbnails are cropped to fit.
const LEFT = ['aspect-[4/5]', 'aspect-[8/7]', 'aspect-[9/10]'];
const RIGHT = ['aspect-[8/7]', 'aspect-[3/4]', 'aspect-square'];

// Every photo is on the wall. The newest also show as cards above it. Tap for full size.
// Plain <img> tags: photos are already resized, and next/image would use Vercel's image quota.
// `filter` (the tag chips) sits between the cards and the wall. With a tag chosen the guest is
// browsing, so `filtered` turns the cards off and leaves the wall.
export function Gallery(props: {
  photos: GalleryPhoto[];
  tags: string[];
  isAdmin: boolean;
  empty: string;
  filter: ReactNode;
  filtered: boolean;
}) {
  const { photos, tags, isAdmin, empty, filter, filtered } = props;
  // Which photo is open, and whether it was tapped on a card or on the wall, so the view
  // grows from (and shrinks back to) the one that was tapped.
  const [opened, setOpened] = useState<Opened | null>(null);
  // Read from the latest server data, so a hide or a tag change shows at once. A deleted
  // photo (or one that left the current filter) closes the view.
  const open = photos.find((p) => p.id === opened?.id);
  const show = (id: string, from: Place) => startTransition(() => setOpened({ id, from }));
  const latest = filtered ? [] : photos.filter((p) => p.recent).slice(0, LATEST);
  const columns = [photos.filter((_, i) => i % 2 === 0), photos.filter((_, i) => i % 2 === 1)];

  return (
    // One block, so the viewer inside it does not get the rise-in animation of <main>'s children.
    <div className="-mt-3 flex flex-col gap-4">
      {latest.length > 0 && <Latest photos={latest} opened={opened} onOpen={(id) => show(id, 'card')} />}
      {filter}
      {photos.length === 0 && <p className="text-[15px] text-muted">{empty}</p>}
      {photos.length > 0 && (
        <section aria-label="More photos" className="grid grid-cols-2 items-start gap-2">
          {columns.map((column, c) => (
            <ul key={c} className="flex flex-col gap-2">
              {column.map((photo, i) => (
                <li key={photo.id}>
                  <button
                    type="button"
                    onClick={() => show(photo.id, 'wall')}
                    aria-label={photoLabel(photo)}
                    className="relative block w-full"
                  >
                    <Morph photo={photo} place="wall" opened={opened}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photo.thumbUrl}
                        alt=""
                        loading="lazy"
                        className={`${(c === 0 ? LEFT : RIGHT)[i % 3]} w-full rounded-xl bg-card object-cover ${photo.hidden ? 'opacity-40' : ''}`}
                      />
                    </Morph>
                    {photo.hidden && (
                      <span className="absolute top-2 left-2">
                        <Tag>Hidden</Tag>
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          ))}
        </section>
      )}

      {open && opened && (
        <PhotoView
          key={open.id}
          photo={open}
          name={morphName(open.id, opened.from)}
          tags={tags}
          isAdmin={isAdmin}
          onClose={() => startTransition(() => setOpened(null))}
        />
      )}
    </div>
  );
}

const photoLabel = (photo: GalleryPhoto) =>
  `Photo by ${photo.by}${photo.caption ? `: ${photo.caption}` : ''}${photo.hidden ? ', hidden' : ''}`;

// Big cards that swipe sideways and snap, with dots for the card in view.
function Latest({ photos, opened, onOpen }: { photos: GalleryPhoto[]; opened: Opened | null; onOpen: (id: string) => void }) {
  const [current, setCurrent] = useState(0);
  const onScroll = (e: UIEvent<HTMLUListElement>) => {
    const list = e.currentTarget;
    const card = list.firstElementChild as HTMLElement | null;
    if (card) setCurrent(Math.round(list.scrollLeft / (card.offsetWidth + 12)));
  };

  return (
    <section aria-label="Latest photos" className="flex flex-col gap-3">
      <ul
        onScroll={onScroll}
        className="-mx-6 flex snap-x snap-mandatory scroll-px-6 gap-3 overflow-x-auto px-6 [scrollbar-width:none]"
      >
        {photos.map((photo, n) => (
          <li key={photo.id} className={`${photos.length > 1 ? 'w-[calc(100%-56px)]' : 'w-full'} shrink-0 snap-start`}>
            <button
              type="button"
              onClick={() => onOpen(photo.id)}
              aria-label={photoLabel(photo)}
              className="relative flex aspect-[4/5] w-full items-end overflow-hidden rounded-3xl bg-card text-left text-hero-text shadow-[0_0_0_1px_var(--color-line),0_24px_44px_-20px_color-mix(in_srgb,var(--color-glow)_70%,transparent)]"
            >
              <Morph photo={photo} place="card" opened={opened}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.thumbUrl}
                  alt=""
                  loading={n === 0 ? 'eager' : 'lazy'}
                  className={`absolute inset-0 size-full object-cover ${photo.hidden ? 'opacity-40' : ''}`}
                />
              </Morph>
              <span className="absolute top-4 left-4 flex gap-2">
                {n === 0 && (
                  <span className="rounded-full bg-bar/50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em]">
                    New · {photo.age}
                  </span>
                )}
                {photo.hidden && <Tag>Hidden</Tag>}
              </span>
              <span className="relative flex w-full min-w-0 flex-col gap-0.5 bg-[linear-gradient(180deg,transparent,color-mix(in_srgb,var(--color-bar)_85%,transparent))] px-[18px] pt-14 pb-4">
                <span className="truncate text-[20px] font-bold">{photo.caption ?? photo.by}</span>
                <span className="truncate text-[13px] text-hero-muted">
                  {[photo.caption ? photo.by : null, photo.tag].filter(Boolean).join(' · ')}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {photos.length > 1 && (
        <div aria-hidden="true" className="flex justify-center gap-1.5">
          {photos.map((photo, n) => (
            <span key={photo.id} className={`h-1.5 rounded-full transition-all ${n === current ? 'w-[18px] bg-text' : 'w-1.5 bg-line'}`} />
          ))}
        </div>
      )}
    </section>
  );
}

// The photo grows into the full view, and shrinks back on close. Opening and closing run in a
// transition, which is what starts the morph. `default="none"` keeps other updates still.
// A new photo is both a card and a wall tile, so each place has its own name. The tapped one
// hands its name to the full view, so only one element has it.
type Place = 'card' | 'wall';
type Opened = { id: string; from: Place };
const morphName = (id: string, place: Place) => `photo-${place}-${id}`;

function Morph(props: { photo: GalleryPhoto; place: Place; opened: Opened | null; children: ReactNode }) {
  const { photo, place, opened, children } = props;
  if (opened?.id === photo.id && opened.from === place) return children;
  return <PhotoMorph name={morphName(photo.id, place)}>{children}</PhotoMorph>;
}

function PhotoMorph({ name, children }: { name: string; children: ReactNode }) {
  return (
    <ViewTransition name={name} share="morph" default="none">
      {children}
    </ViewTransition>
  );
}

function PhotoView(props: { photo: GalleryPhoto; name: string; tags: string[]; isAdmin: boolean; onClose: () => void }) {
  const { photo, name, tags, isAdmin, onClose } = props;
  const [pending, start] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = (work: () => Promise<{ error?: string } | void>) =>
    start(async () => {
      setError(null);
      const result = await work();
      if (result?.error) setError(result.error);
    });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Photo by ${photo.by}`}
      className="fixed inset-0 z-10 flex flex-col bg-bg pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="flex min-h-0 flex-1 items-center justify-center">
        {/* Long-press saves it on a phone. */}
        <PhotoMorph name={name}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo.fullUrl} alt={photo.caption ?? `Photo by ${photo.by}`} className="max-h-full max-w-full object-contain" />
        </PhotoMorph>
      </div>
      <div className="mx-auto flex w-full max-w-xl flex-col gap-3 px-6 py-4">
        <div className="flex items-end justify-between gap-4">
          <p className="flex min-w-0 flex-col gap-1">
            <span className="flex items-center gap-2 text-[15px] font-semibold text-text">
              {photo.by}
              {photo.tag && <span className="text-[13px] font-medium text-muted">· {photo.tag}</span>}
              {photo.hidden && <Tag>Hidden</Tag>}
            </span>
            {photo.caption && <span className="text-[15px] leading-normal text-body">{photo.caption}</span>}
          </p>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>

        {isAdmin && (
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm text-body">
              Tag
              <select
                value={photo.tag ?? ''}
                disabled={pending}
                onChange={(e) => run(() => setTag(photo.id, e.target.value || null))}
                className="h-11 rounded-full border border-line bg-bg px-4 text-[16px] text-text"
              >
                <option value="">No tag</option>
                {tags.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <Button variant="secondary" disabled={pending} onClick={() => run(() => setHidden(photo.id, !photo.hidden))}>
              {photo.hidden ? 'Unhide' : 'Hide'}
            </Button>
          </div>
        )}

        {(photo.mine || isAdmin) &&
          (confirming ? (
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm text-body">Delete for everyone?</span>
              <Button disabled={pending} onClick={() => run(() => deletePhoto(photo.id))}>
                Yes, delete
              </Button>
              <Button variant="secondary" disabled={pending} onClick={() => setConfirming(false)}>
                Keep
              </Button>
            </div>
          ) : (
            <div>
              <Button variant="secondary" disabled={pending} onClick={() => setConfirming(true)}>
                Delete
              </Button>
            </div>
          ))}

        {error && (
          <p role="alert" className="text-sm font-semibold text-highlight">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
