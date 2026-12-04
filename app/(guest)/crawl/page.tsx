import { Suspense } from 'react';
import { PageShell } from '@/components/PageShell';
import { rules, teaser } from '@/content/crawl';
import { requireGuest } from '@/lib/auth';
import { crawlState } from '@/lib/crawl';
import { CrawlView } from './CrawlView';

export default function CrawlPage() {
  return (
    <PageShell active="crawl">
      <Suspense fallback={<p className="text-[15px] text-muted">Loading…</p>}>
        <CrawlContent />
      </Suspense>
    </PageShell>
  );
}

async function CrawlContent() {
  // Both at once. The state never leaves the server if there is no guest: requireGuest redirects.
  const [me, initial] = await Promise.all([requireGuest('/crawl'), crawlState()]);
  return <CrawlView initial={initial} myTeamId={me.teamId} rules={rules} teaser={teaser} />;
}
