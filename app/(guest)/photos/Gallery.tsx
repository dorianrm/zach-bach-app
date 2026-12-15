'use client';

import { startTransition, useState, useTransition, ViewTransition, type ReactNode } from 'react';
import { Button } from '@/components/Button';
import { Tag } from '@/components/Tag';
import { mergeGallery } from '@/lib/photos';
import { deletePhoto, loadOlderPhotos, setHidden, setTag } from './actions';
import type { GalleryPage } from './gallery-page';

export type GalleryPhoto = {
  id: string;
  createdAt: string; // as the database sent it, so the next page starts exactly after it
  thumbUrl: string;
  fullUrl: string;
  caption: string | null;
  by: string;
  tag: string | null;
  hidden: boolean;
  mine: boolean;
  time: string; // 'Fri 9:42 PM', for the hero card
};

// Every photo shown is on the wall. The newest is also a big card above it. Tap for full size.
// Plain <img> tags: photos are already resized, and next/image would use Vercel's image quota.
// `filter` (the tag chips) sits at the top, above the card and the wall, so the floating Add
// photos button never covers it on first load. With a tag chosen the guest is browsing, so the
// card is off and the wall stays.
// The server sends the first page. "Show older photos" adds the next pages from the phone.
export function Gallery(props: {
  first: GalleryPage;
  tag: string | null;
  tags: string[];
  isAdmin: boolean;
  empty: string;
  filter: ReactNode;
}) {
  const { tag, tags, isAdmin, empty, filter } = props;
  const filtered = tag !== null;
  // The first page comes again after every upload, delete or hide (refresh()). Older pages
  // already on screen stay after it, without repeats (mergeGallery).
  const [first, setFirst] = useState(props.first);
  const [photos, setPhotos] = useState(props.first.photos);
  // Whether more come after the older pages. Null until one is loaded: then the first page says.
  const [olderMore, setOlderMore] = useState<boolean | null>(null);
  if (props.first !== first) {
    setFirst(props.first);
    setPhotos(mergeGallery(props.first.photos, props.first.more, photos));
    if (!props.first.more) setOlderMore(null);
  }
  const more = olderMore ?? props.first.more;
  const [loading, startLoading] = useTransition();
  const [loadFailed, setLoadFailed] = useState(false);
  const showOlder = () => {
    const last = photos.at(-1);
    if (!last) return;
    startLoading(async () => {
      setLoadFailed(false);
      try {
        const page = await loadOlderPhotos(tag, { createdAt: last.createdAt, id: last.id });
        setPhotos((list) => {
          const seen = new Set(list.map((p) => p.id));
          return [...list, ...page.photos.filter((p) => !seen.has(p.id))];
        });
        setOlderMore(page.more);
      } catch {
        setLoadFailed(true);
      }
    });
  };
  // A delete, hide or tag change from the full view. The first page also comes again from the
  // server, but an older page only changes here. A photo moved off the chosen tag leaves.
  const changed = (id: string, change: Partial<GalleryPhoto> | null) =>
    setPhotos((list) =>
      list.flatMap((p) => {
        if (p.id !== id) return [p];
        const next = change && { ...p, ...change };
        return next && (!tag || next.tag === tag) ? [next] : [];
      }),
    );
  // Which photo is open, and whether it was tapped on the card or on the wall, so the view
  // grows from (and shrinks back to) the one that was tapped.
  const [opened, setOpened] = useState<Opened | null>(null);
  // Read from the photos shown, so a hide or a tag change shows at once. A deleted photo (or
  // one that left the current filter) closes the view.
  const open = photos.find((p) => p.id === opened?.id);
  const show = (id: string, from: Place) => startTransition(() => setOpened({ id, from }));
  const newest = filtered ? undefined : photos[0];

  return (
    // One block, so the viewer inside it does not get the rise-in animation of <main>'s children.
    <div className="-mt-3 flex flex-col gap-4">
      {filter}
      {newest && <Hero photo={newest} opened={opened} onOpen={() => show(newest.id, 'card')} />}
      {photos.length === 0 && <p className="text-[15px] text-muted">{empty}</p>}
      {photos.length > 0 && (
        // Three square tiles per row, newest first, about 15 on a phone screen. Thumbnails are
        // 400 px on the short side (prepare.ts), so they fill a cell sharp and are cropped to fit.
        <section aria-label="More photos">
          <ul className="grid grid-cols-3 gap-1.5">
            {photos.map((photo) => (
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
                      className={`aspect-square w-full rounded-lg bg-card object-cover ${photo.hidden ? 'opacity-40' : ''}`}
                    />
                  </Morph>
                  {photo.hidden && (
                    <span className="absolute top-1.5 left-1.5">
                      <Tag>Hidden</Tag>
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {more && photos.length > 0 && (
        <div className="flex flex-col items-center gap-2">
          <Button variant="secondary" disabled={loading} onClick={showOlder}>
            {loading ? 'Loading…' : 'Show older photos'}
          </Button>
          {loadFailed && (
            <p role="alert" className="text-sm font-semibold text-highlight">
              Not loaded. Check your signal and tap again.
            </p>
          )}
        </div>
      )}

      {open && opened && (
        <PhotoView
          key={open.id}
          photo={open}
          name={morphName(open.id, opened.from)}
          tags={tags}
          isAdmin={isAdmin}
          onChanged={(change) => changed(open.id, change)}
          onClose={() => startTransition(() => setOpened(null))}
        />
      )}
    </div>
  );
}

const photoLabel = (photo: GalleryPhoto) =>
  `Photo by ${photo.by}${photo.caption ? `: ${photo.caption}` : ''}${photo.hidden ? ', hidden' : ''}`;

// The newest photo, big, with the time it went up.
function Hero(props: { photo: GalleryPhoto; opened: Opened | null; onOpen: () => void }) {
  const { photo, opened, onOpen } = props;
  return (
    <section aria-label="Newest photo">
      <button
        type="button"
        onClick={onOpen}
        aria-label={photoLabel(photo)}
        className="relative flex aspect-[4/3] w-full items-end overflow-hidden rounded-3xl bg-card text-left text-hero-text shadow-[0_0_0_1px_var(--color-line),0_24px_44px_-20px_color-mix(in_srgb,var(--color-glow)_70%,transparent)]"
      >
        <Morph photo={photo} place="card" opened={opened}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photo.thumbUrl}
            alt=""
            className={`absolute inset-0 size-full object-cover ${photo.hidden ? 'opacity-40' : ''}`}
          />
        </Morph>
        <span className="absolute top-4 left-4 flex gap-2">
          <span className="rounded-full bg-bar/50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em]">
            {photo.time}
          </span>
          {photo.hidden && <Tag>Hidden</Tag>}
        </span>
        <span className="relative flex w-full min-w-0 flex-col gap-0.5 bg-[linear-gradient(180deg,transparent,color-mix(in_srgb,var(--color-bar)_85%,transparent))] px-[18px] pt-14 pb-4">
          <span className="truncate text-[20px] font-bold">{photo.caption ?? photo.by}</span>
          <span className="truncate text-[13px] text-hero-muted">
            {[photo.caption ? photo.by : null, photo.tag].filter(Boolean).join(' · ')}
          </span>
        </span>
      </button>
    </section>
  );
}

// The photo grows into the full view, and shrinks back on close. Opening and closing run in a
// transition, which is what starts the morph. `default="none"` keeps other updates still.
// The newest photo is both the card and a wall tile, so each place has its own name. The tapped one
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

function PhotoView(props: {
  photo: GalleryPhoto;
  name: string;
  tags: string[];
  isAdmin: boolean;
  // After a saved change: the new fields, or null once deleted.
  onChanged: (change: Partial<GalleryPhoto> | null) => void;
  onClose: () => void;
}) {
  const { photo, name, tags, isAdmin, onChanged, onClose } = props;
  const [pending, start] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = (work: () => Promise<{ error?: string } | void>, change: Partial<GalleryPhoto> | null) =>
    start(async () => {
      setError(null);
      const result = await work();
      if (result?.error) setError(result.error);
      else onChanged(change);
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
                onChange={(e) => {
                  const next = e.target.value || null;
                  run(() => setTag(photo.id, next), { tag: next });
                }}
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
            <Button variant="secondary" disabled={pending} onClick={() => run(() => setHidden(photo.id, !photo.hidden), { hidden: !photo.hidden })}>
              {photo.hidden ? 'Unhide' : 'Hide'}
            </Button>
          </div>
        )}

        {(photo.mine || isAdmin) &&
          (confirming ? (
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm text-body">Delete for everyone?</span>
              <Button disabled={pending} onClick={() => run(() => deletePhoto(photo.id), null)}>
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
