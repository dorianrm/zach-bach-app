'use server';

import { refresh } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { BUCKET, UPLOAD_MODES, withBlocked } from '@/lib/photos';
import { blockedGuests } from '@/lib/uploads';

// Opens or closes uploads for every guest. Guest pages read it on their next load.
export async function setUploadMode(form: FormData): Promise<void> {
  await requireAdmin('/admin/photos');
  const mode = UPLOAD_MODES.find((m) => m === form.get('mode'));
  if (!mode) return;
  const { error } = await db().from('settings').upsert({ key: 'uploads_mode', value: mode });
  if (error) throw error;
  refresh();
}

// Stops one guest from uploading, or lets them again. Their photos stay in the gallery.
// Organizers cannot be blocked, so Dorian never locks himself out.
export async function setGuestBlocked(form: FormData): Promise<void> {
  await requireAdmin('/admin/photos');
  const guestId = form.get('guest');
  if (typeof guestId !== 'string') return;
  const { data: guest, error } = await db().from('guests').select('is_admin').eq('id', guestId).maybeSingle();
  if (error) throw error;
  if (!guest || guest.is_admin) return;

  const list = withBlocked(await blockedGuests(), guestId, form.get('blocked') === 'true');
  const saved = await db().from('settings').upsert({ key: 'uploads_blocked', value: list });
  if (saved.error) throw saved.error;
  refresh();
}

// Pre-event reset: clears test photos (Vercel previews use the real database) with no SQL.
// Rows go first, so the gallery never shows a missing file. Files are listed per guest
// folder, which also catches files from uploads that never finished.
export async function deleteAllPhotos(): Promise<void> {
  await requireAdmin('/admin/photos');
  const rows = await db().from('photos').delete().not('id', 'is', null);
  if (rows.error) throw rows.error;

  const bucket = db().storage.from(BUCKET);
  for (const folder of await listAll(bucket, '')) {
    const paths = (await listAll(bucket, folder)).map((name) => `${folder}/${name}`);
    // Storage removes up to 1000 files per call.
    for (let i = 0; i < paths.length; i += LIST_PAGE) {
      const removed = await bucket.remove(paths.slice(i, i + LIST_PAGE));
      if (removed.error) throw removed.error;
    }
  }
  refresh();
}

// Storage lists at most 1000 names per call, and a guest folder holds 2 files per photo.
const LIST_PAGE = 1000;

// Every name in a folder ('' for the guest folders at the top), one page at a time.
async function listAll(bucket: ReturnType<ReturnType<typeof db>['storage']['from']>, folder: string): Promise<string[]> {
  const names: string[] = [];
  for (;;) {
    const page = await bucket.list(folder, { limit: LIST_PAGE, offset: names.length });
    if (page.error) throw page.error;
    names.push(...page.data.map((f) => f.name));
    if (page.data.length < LIST_PAGE) return names;
  }
}
