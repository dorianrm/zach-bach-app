import { Suspense } from 'react';
import { AdminLink } from '@/components/AdminLink';
import { PageShell } from '@/components/PageShell';
import { SoonCard } from '@/components/SoonCard';
import { teaser } from '@/content/photos';
import { requireGuest, type Guest } from '@/lib/auth';
import { db } from '@/lib/db';
import { loadItinerary } from '@/lib/itinerary-edits';
import { adminPageFor, type OrganizerPage } from '@/lib/organizer';
import { photoTags } from '@/lib/photos';
import { isBlocked, uploadStatus } from '@/lib/uploads';
import { Gallery } from './Gallery';
import { loadGalleryPage } from './gallery-page';
import { UploadForm } from './UploadForm';

export default function PhotosPage(props: PageProps<'/photos'>) {
  return (
    <PageShell active="photos">
      <Suspense fallback={<p className="text-[15px] text-muted">Loading…</p>}>
        <PhotosContent searchParams={props.searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function PhotosContent({ searchParams }: { searchParams: PageProps<'/photos'>['searchParams'] }) {
  const [me, { mode, open }] = await Promise.all([requireGuest('/photos'), uploadStatus()]);
  // Before Dorian opens uploads: no gallery, no tags and no counts, like Bingo and Crawl.
  // No photo leaves the server, so a test photo left behind stays out of sight.
  const admin = adminPageFor('photos', me.isAdmin);
  if (mode === 'hidden') {
    return (
      <>
        <Title eyebrow="All weekend" admin={admin} />
        <SoonCard title="Photos open when the weekend starts." hint={teaser} />
      </>
    );
  }
  const { cards } = await loadItinerary();
  const tags = photoTags(cards);
  const asked = (await searchParams).tag;
  // An unknown ?tag= shows every photo.
  const tag = typeof asked === 'string' && tags.includes(asked) ? asked : null;
  const [first, counts, blocked] = await Promise.all([loadGalleryPage(me, tag), photoCounts(me), isBlocked(me.id)]);
  const { photos: total, people } = counts;

  // Direct children of <main>: each one rises in on load, and the floating button (UploadForm)
  // must not sit inside a section that moves while it does.
  return (
    <>
      <section className="flex flex-col gap-3">
        <Title
          eyebrow={`${total} ${total === 1 ? 'photo' : 'photos'}${people > 0 ? ` · ${people} ${people === 1 ? 'person' : 'people'}` : ''}`}
          admin={admin}
        />
        {!(open && !blocked) && (
          <p className="rounded-xl bg-card p-[18px] text-[15px] text-body">
            {/* A blocked guest sees what everyone sees when uploads are paused, so a block is never singled out. */}
            Uploads are paused.
          </p>
        )}
      </section>
      <Gallery
        first={first}
        tag={tag}
        tags={tags}
        isAdmin={me.isAdmin}
        empty={tag ? `No ${tag} photos yet.` : 'No photos yet.'}
        filter={
          <nav aria-label="Filter by tag" className="-mx-6 flex gap-2 overflow-x-auto px-6 [scrollbar-width:none]">
            {[null, ...tags].map((t) => {
              const active = t === tag;
              const count = t ? counts.tags[t] : undefined;
              return (
                <a
                  key={t ?? 'all'}
                  href={t ? `/photos?tag=${encodeURIComponent(t)}` : '/photos'}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm no-underline ${
                    active ? 'bg-text font-bold text-bg' : 'font-semibold text-body ring-1 ring-line ring-inset'
                  }`}
                >
                  {t ?? 'All'}
                  {/* Hidden from the link name, so "Crawl" still names the Crawl chip. */}
                  {count && <span aria-hidden="true" className={active ? 'text-bg/70' : 'text-muted'}>{count}</span>}
                </a>
              );
            })}
          </nav>
        }
      />
      {open && !blocked && <UploadForm tags={tags} cards={cards} />}
    </>
  );
}

// The same title as Bingo and Crawl: a yellow line over the big name.
function Title({ eyebrow, admin }: { eyebrow: string; admin?: OrganizerPage }) {
  return (
    <div className="flex flex-col gap-0.5">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-highlight">{eyebrow}</p>
      <div className="flex items-center gap-1.5">
        <h2 className="text-[52px] leading-[0.9] font-black font-stretch-condensed uppercase">Photos</h2>
        <AdminLink page={admin} />
      </div>
    </div>
  );
}

// Every photo the guest can see: total, people, and per tag (migration 0015). Hidden photos
// count only for the organizer, who sees them in the gallery.
type Counts = { photos: number; people: number; tags: Record<string, number> };
async function photoCounts(me: Guest): Promise<Counts> {
  const { data, error } = await db().rpc('photo_counts', { p_include_hidden: me.isAdmin });
  if (error) throw error;
  return data as Counts;
}
