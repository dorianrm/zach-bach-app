import { Suspense } from 'react';
import { PageShell } from '@/components/PageShell';
import { rules, teaser } from '@/content/crawl';
import { requireGuest } from '@/lib/auth';
import { keepGroomOut } from '@/lib/groom';
import { crawlState } from '@/lib/crawl';
import { timeRange } from '@/lib/itinerary';
import { loadItinerary } from '@/lib/itinerary-edits';
import { adminPageFor } from '@/lib/organizer';
import { CrawlTitle, CrawlView } from './CrawlView';

export default function CrawlPage() {
  return (
    <PageShell active="crawl">
      {/* The title while the state loads, like Bingo, so it never pops in. */}
      <Suspense
        fallback={
          <>
            <CrawlTitle />
            <p className="text-[15px] text-muted">Loading…</p>
          </>
        }
      >
        <CrawlContent />
      </Suspense>
    </PageShell>
  );
}

async function CrawlContent() {
  // All at once. The state never leaves the server if there is no guest: requireGuest redirects.
  const [me, initial, itinerary] = await Promise.all([requireGuest('/crawl'), crawlState(), loadItinerary()]);
  await keepGroomOut(me);
  // The crawl's times from the Plan tab, with Dorian's edits from Plan admin.
  const card = itinerary.cards.find((c) => c.tag === 'Crawl');
  return (
    <CrawlView
      initial={initial}
      myName={me.name}
      rules={rules}
      teaser={teaser}
      hours={card ? timeRange(card) : null}
      admin={adminPageFor('crawl', me.isAdmin)}
    />
  );
}
