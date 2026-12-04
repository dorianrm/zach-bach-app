import 'server-only';
import type { Guest } from '@/lib/auth';
import { db } from '@/lib/db';
import { GALLERY_PAGE, photoTime, photoUrl, type PhotoKey } from '@/lib/photos';
import type { GalleryPhoto } from './Gallery';

export type GalleryPage = { photos: GalleryPhoto[]; more: boolean };

// One page of the gallery, newest first: the first GALLERY_PAGE photos, or the ones after
// `after` (the last photo a phone shows). Only the chosen tag's when a chip is on. Guests never
// get hidden photos. The organizer sees them, marked, to unhide.
// Shared by the Photos page (first page) and "Show older photos" (loadOlderPhotos).
export async function loadGalleryPage(me: Guest, tag: string | null, after?: PhotoKey): Promise<GalleryPage> {
  let query = db()
    .from('photos')
    .select('id, guest_id, caption, tag, hidden, created_at, guests(name)')
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    // One more than a page, to know whether "Show older photos" has anything to show.
    .limit(GALLERY_PAGE + 1);
  if (!me.isAdmin) query = query.eq('hidden', false);
  if (tag) query = query.eq('tag', tag);
  // Older than `after`, or the same instant with a lower id. parsePhotoKey checked both values.
  if (after) query = query.or(`created_at.lt."${after.createdAt}",and(created_at.eq."${after.createdAt}",id.lt.${after.id})`);
  const { data, error } = await query;
  if (error) throw error;
  return { photos: data.slice(0, GALLERY_PAGE).map((row) => toPhoto(me, row)), more: data.length > GALLERY_PAGE };
}

type Row = {
  id: string;
  guest_id: string;
  caption: string | null;
  tag: string | null;
  hidden: boolean;
  created_at: string;
  guests: { name: string } | { name: string }[] | null;
};

// The app's own photo URLs, the same on every load, so phones keep the files (see photoUrl).
// The full-size file is only downloaded when a guest taps the photo.
function toPhoto(me: Guest, row: Row): GalleryPhoto {
  // One guest per photo. The generated type allows an array, so take the first.
  const guest = Array.isArray(row.guests) ? row.guests[0] : row.guests;
  return {
    id: row.id,
    createdAt: row.created_at,
    thumbUrl: photoUrl(row.id, 'thumb'),
    fullUrl: photoUrl(row.id, 'full'),
    caption: row.caption,
    by: guest?.name ?? 'A guest',
    tag: row.tag,
    hidden: row.hidden,
    mine: row.guest_id === me.id,
    time: photoTime(row.created_at),
  };
}
