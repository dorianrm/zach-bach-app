import { Suspense } from 'react';
import { PageShell } from '@/components/PageShell';
import { ToastProvider } from '@/components/Toast';
import { requireAdmin } from '@/lib/auth';
import { CrawlTabs, tabHref, toTab } from './CrawlTabs';
import { LiveTab } from './LiveTab';
import { RouteTab } from './RouteTab';
import { ScoresTab } from './ScoresTab';
import { TeamsTab } from './TeamsTab';

export default function AdminCrawlPage({ searchParams }: PageProps<'/admin/crawl'>) {
  return (
    <PageShell active="more">
      <section className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.16em] text-muted">Crawl admin</h2>
          <a href="/admin" className="text-sm text-link">
            Admin
          </a>
        </div>
        <Suspense fallback={<p className="text-[15px] text-muted">Loading…</p>}>
          <CrawlAdmin searchParams={searchParams} />
        </Suspense>
      </section>
    </PageShell>
  );
}

// Live is the night-of screen. Route, Teams and Scores fix things on any stop, any time.
async function CrawlAdmin({ searchParams }: Pick<PageProps<'/admin/crawl'>, 'searchParams'>) {
  const tab = toTab((await searchParams).tab);
  await requireAdmin(tabHref(tab));
  return (
    <ToastProvider lift={tab === 'live'}>
      <CrawlTabs current={tab} />
      {tab === 'live' && <LiveTab />}
      {tab === 'route' && <RouteTab />}
      {tab === 'teams' && <TeamsTab />}
      {tab === 'scores' && <ScoresTab />}
    </ToastProvider>
  );
}
