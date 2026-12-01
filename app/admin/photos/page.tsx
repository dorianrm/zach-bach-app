import { Suspense } from 'react';
import { AdminGroup, GuestsSee } from '@/components/AdminGroup';
import { ModeSwitch } from '@/components/ModeSwitch';
import { PageShell } from '@/components/PageShell';
import { Tag } from '@/components/Tag';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import type { UploadMode } from '@/lib/photos';
import { blockedGuests, uploadStatus } from '@/lib/uploads';
import { deleteAllPhotos, setGuestBlocked, setUploadMode } from './actions';

const choices: { value: UploadMode; label: string; detail: string }[] = [
  { value: 'hidden', label: 'Hidden', detail: 'No uploads yet. Guests see "Photos open when the weekend starts." Tap Open on Fri Dec 18 at 6:00 PM.' },
  { value: 'open', label: 'Open', detail: 'Guests add photos.' },
  { value: 'locked', label: 'Locked', detail: 'Uploads are paused. Guests still see the gallery.' },
];

export default function AdminPhotosPage() {
  return (
    <PageShell active="more">
      <section className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.16em] text-muted">Photos admin</h2>
          <a href="/admin" className="text-sm text-link">
            Admin
          </a>
        </div>
        <Suspense fallback={<p className="text-[15px] text-muted">Loading…</p>}>
          <PhotosAdmin />
        </Suspense>
      </section>
    </PageShell>
  );
}

async function PhotosAdmin() {
  await requireAdmin('/admin/photos');
  const [{ mode }, total, hidden, guests, blocked] = await Promise.all([
    uploadStatus(),
    countPhotos(false),
    countPhotos(true),
    listGuests(),
    blockedGuests(),
  ]);
  const blockedCount = guests.filter((g) => blocked.includes(g.id)).length;

  return (
    <>
      <GuestsSee>
        <ModeSwitch label="Upload switch" choices={choices} current={mode} action={setUploadMode} />
      </GuestsSee>

      <AdminGroup title="Uploaders">
        {/* The title counts blocked guests, so a block shows even while this is closed. Not opened
            by code: a tap stays open after the refresh, even when it allows the last blocked guest. */}
        <details className="rounded-xl bg-card p-[18px]">
          <summary className="cursor-pointer text-base font-semibold text-link">
            Block a guest from uploading{blockedCount > 0 ? ` (${blockedCount} blocked)` : ''}
          </summary>
          <p className="pt-3 text-[15px] text-body">Stops new uploads only. Their photos stay up. Hide one from the Photos tab.</p>
          <ul className="flex flex-col divide-y divide-line pt-2">
            {guests.map((g) => {
              const isBlocked = blocked.includes(g.id);
              return (
                <li key={g.id} className="flex min-h-14 items-center justify-between gap-3">
                  <span className="flex items-center gap-2.5 text-[15px] font-semibold text-text">
                    {g.name}
                    {isBlocked && <Tag>Blocked</Tag>}
                  </span>
                  <form action={setGuestBlocked}>
                    <input type="hidden" name="guest" value={g.id} />
                    <input type="hidden" name="blocked" value={String(!isBlocked)} />
                    <button
                      type="submit"
                      aria-label={`${isBlocked ? 'Allow' : 'Block'} ${g.name}`}
                      className="min-h-11 rounded-full border border-line px-[18px] text-sm font-semibold text-link"
                    >
                      {isBlocked ? 'Allow' : 'Block'}
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
        </details>
      </AdminGroup>

      <AdminGroup title="Gallery">
        <p className="text-[15px] text-body">
          {total === 1 ? '1 photo' : `${total} photos`} in the gallery{hidden > 0 ? `, ${hidden} hidden` : ''}. Hide, retag
          or delete one from its full view on the Photos tab.
        </p>
      </AdminGroup>
      {/* Two taps, so a stray tap cannot wipe the gallery. For clearing test photos before Dec 18. */}
      {total > 0 && (
        <AdminGroup title="Reset">
          <details className="rounded-xl bg-card p-[18px]">
            <summary className="cursor-pointer text-base font-semibold text-link">Delete all photos</summary>
            <div className="flex flex-col gap-3 pt-3">
              <p className="text-[15px] text-body">
                For clearing test photos before the weekend. Removes every photo and file for everyone. It cannot be undone.
              </p>
              <form action={deleteAllPhotos}>
                <button
                  type="submit"
                  className="min-h-11 w-full rounded-full bg-primary px-[18px] text-sm font-semibold text-hero-text"
                >
                  Yes, delete all {total}
                </button>
              </form>
            </div>
          </details>
        </AdminGroup>
      )}
    </>
  );
}

async function countPhotos(hiddenOnly: boolean): Promise<number> {
  let query = db().from('photos').select('id', { count: 'exact', head: true });
  if (hiddenOnly) query = query.eq('hidden', true);
  const { count, error } = await query;
  if (error) throw error;
  return count ?? 0;
}

// Everyone who can upload. Organizers are left out: they cannot be blocked.
async function listGuests(): Promise<{ id: string; name: string }[]> {
  const { data, error } = await db().from('guests').select('id, name').eq('is_admin', false).order('name');
  if (error) throw error;
  return data;
}
