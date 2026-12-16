import { Suspense } from 'react';
import { PageShell } from '@/components/PageShell';
import { requireAdmin } from '@/lib/auth';
import { LaunchChecklist } from './LaunchChecklist';

export default function LaunchPage() {
  return (
    <PageShell active="more">
      <section className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.16em] text-muted">Launch checklist</h2>
          <a href="/more" className="text-sm text-link">
            Me
          </a>
        </div>
        <Suspense fallback={<p className="text-[15px] text-muted">Loading…</p>}>
          <Checklist />
        </Suspense>
      </section>
    </PageShell>
  );
}

async function Checklist() {
  await requireAdmin('/admin/launch');
  return <LaunchChecklist />;
}
