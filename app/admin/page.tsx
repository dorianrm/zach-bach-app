import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { PageShell } from '@/components/PageShell';
import { getSession, requireGuest, safeNext } from '@/lib/auth';
import { isAdmin } from '@/lib/session';
import { AdminLoginForm } from './AdminLoginForm';

export default function AdminPage({ searchParams }: PageProps<'/admin'>) {
  return (
    <PageShell active="more">
      <section className="flex flex-col gap-4">
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.16em] text-muted">Admin</h2>
        <Suspense fallback={<p className="text-[15px] text-muted">Loading…</p>}>
          <AdminHome searchParams={searchParams} />
        </Suspense>
      </section>
    </PageShell>
  );
}

// Only the PIN prompt for the 12-hour admin window. ?next= is the organizer page that sent
// Dorian here, and the PIN returns there. It lists nothing: Me lists the organizer pages.
async function AdminHome({ searchParams }: Pick<PageProps<'/admin'>, 'searchParams'>) {
  const next = safeNext((await searchParams).next);
  const here = next === '/' ? '/admin' : `/admin?next=${encodeURIComponent(next)}`;
  const guest = await requireGuest(here);
  if (!guest.isAdmin) return <p className="text-[15px] text-body">This page is for the organizer only.</p>;
  if (!isAdmin(await getSession())) return <AdminLoginForm next={next === '/' ? '/admin' : next} />;

  // Already unlocked: nothing to show here. Back to the page that asked, or to Me, where the
  // organizer pages are listed.
  redirect(next === '/' || next === '/admin' ? '/more' : next);
}
