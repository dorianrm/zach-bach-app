import { Suspense } from 'react';
import { PageShell } from '@/components/PageShell';
import { PageTitle } from '@/components/PageTitle';
import { requireGuest } from '@/lib/auth';
import { PinForm } from './PinForm';

export default function ChangePinPage() {
  return (
    <PageShell active="more">
      <section className="flex flex-col gap-4">
        <PageTitle eyebrow="Your account" title="Change PIN" />
        <Suspense fallback={<p className="text-[15px] text-muted">Loading…</p>}>
          <PinContent />
        </Suspense>
      </section>
    </PageShell>
  );
}

async function PinContent() {
  const me = await requireGuest('/more/pin');
  if (me.isAdmin) return <p className="text-[15px] text-body">The admin PIN changes in Vercel, not here.</p>;
  return <PinForm />;
}
