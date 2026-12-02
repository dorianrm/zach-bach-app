import { Suspense } from 'react';
import { PageShell } from '@/components/PageShell';
import { SoonCard } from '@/components/SoonCard';
import { teaser } from '@/content/photos';
import { requireGuest, type Guest } from '@/lib/auth';
import { db } from '@/lib/db';
import { loadItinerary } from '@/lib/itinerary-edits';
import { BUCKET, photoTags, photoTime } from '@/lib/photos';
import { isBlocked, uploadStatus } from '@/lib/uploads';
import { Gallery, type GalleryPhoto } from './Gallery';
import { UploadForm } from './UploadForm';

// Signed view URLs last 1 hour. A page left open longer needs a pull to refresh.
const VIEW_SECONDS = 60 * 60;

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
  const me = await requireGuest('/photos');
  // Before Dorian opens uploads: no gallery, no tags and no counts, like Bingo and Crawl.
  // No photo leaves the server, so a test photo left behind stays out of sight.
  const { mode, open } = await uploadStatus();
  if (mode === 'hidden') {
    return (
      <>
        <Title eyebrow="All weekend" />
        <SoonCard title="Photos open when the weekend starts." hint={teaser} />
      </>
    );
  }
  const { cards } = await loadItinerary();
  const tags = photoTags(cards);
  const asked = (await searchParams).tag;
  // An unknown ?tag= shows every photo.
  const tag = typeof asked === 'string' && tags.includes(asked) ? asked : null;
  const [rows, blocked] = await Promise.all([listRows(me), isBlocked(me.id)]);
  const photos = await withUrls(me, tag ? rows.filter((r) => r.tag === tag) : rows);
  const people = new Set(rows.map((r) => r.guest_id)).size;
  const counts = new Map<string, number>();
  for (const r of rows) if (r.tag) counts.set(r.tag, (counts.get(r.tag) ?? 0) + 1);

  // Direct children of <main>: each one rises in on load, and the floating button (UploadForm)
  // must not sit inside a section that moves while it does.
  return (
    <>
      <section className="flex flex-col gap-3">
        <Title
          eyebrow={`${rows.length} ${rows.length === 1 ? 'photo' : 'photos'}${people > 0 ? ` · ${people} ${people === 1 ? 'person' : 'people'}` : ''}`}
        />
        {!(open && !blocked) && (
          <p className="rounded-xl bg-card p-[18px] text-[15px] text-body">
            {/* A blocked guest sees what everyone sees when uploads are paused, so a block is never singled out. */}
            Uploads are paused.
          </p>
        )}
      </section>
      <Gallery
        photos={photos}
        tags={tags}
        isAdmin={me.isAdmin}
        empty={tag ? `No ${tag} photos yet.` : 'No photos yet.'}
        filtered={tag !== null}
        filter={
          <nav aria-label="Filter by tag" className="-mx-6 flex gap-2 overflow-x-auto px-6 [scrollbar-width:none]">
            {[null, ...tags].map((t) => {
              const active = t === tag;
              const count = t ? counts.get(t) : undefined;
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
function Title({ eyebrow }: { eyebrow: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-highlight">{eyebrow}</p>
      <h2 className="text-[52px] leading-[0.9] font-black font-stretch-condensed uppercase">Photos</h2>
    </div>
  );
}

type Row = { id: string; guest_id: string; path: string; thumb_path: string; caption: string | null; tag: string | null; hidden: boolean; created_at: string; by: string };

// Newest first. Guests never get hidden photos. The organizer sees them, marked, to unhide.
// Every row comes back, so the header and the chips can count them all.
async function listRows(me: Guest): Promise<Row[]> {
  let query = db()
    .from('photos')
    .select('id, guest_id, path, thumb_path, caption, tag, hidden, created_at, guests(name)')
    .order('created_at', { ascending: false });
  if (!me.isAdmin) query = query.eq('hidden', false);
  const { data, error } = await query;
  if (error) throw error;
  return data.map(({ guests, ...p }) => {
    // One guest per photo. The generated type allows an array, so take the first.
    const guest = Array.isArray(guests) ? guests[0] : guests;
    return { ...p, by: guest?.name ?? 'A guest' };
  });
}

// Signed URLs for both sizes in one Storage call, only for the photos on screen.
// The full-size file is only downloaded when a guest taps the photo.
async function withUrls(me: Guest, rows: Row[]): Promise<GalleryPhoto[]> {
  if (rows.length === 0) return [];
  const paths = rows.flatMap((p) => [p.thumb_path, p.path]);
  const signed = await db().storage.from(BUCKET).createSignedUrls(paths, VIEW_SECONDS);
  if (signed.error) throw signed.error;
  const urls = new Map(signed.data.map((s) => [s.path, s.signedUrl]));

  return rows.map((p) => ({
    id: p.id,
    thumbUrl: urls.get(p.thumb_path) ?? '',
    fullUrl: urls.get(p.path) ?? '',
    caption: p.caption,
    by: p.by,
    tag: p.tag,
    hidden: p.hidden,
    mine: p.guest_id === me.id,
    time: photoTime(p.created_at),
  }));
}
