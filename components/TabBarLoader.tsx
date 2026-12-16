import { connection } from 'next/server';
import { currentGuest } from '@/lib/auth';
import { surpriseOf } from '@/lib/groom';
import { parseBingoMode } from '@/lib/bingo';
import { parseUploadMode } from '@/lib/photos';
import { setting } from '@/lib/settings';
import { HiddenTabsSync } from './HiddenTabsSync';
import { TabBar, type Tab } from './TabBar';

// The tabs Dorian has not opened yet. Each follows the switch that locks its page, so the
// badge and the page never disagree: Crawl while it is Hidden, Bingo while hidden,
// Photos until uploads open.
async function soonTabs(): Promise<Tab[]> {
  const [teams, bingo, uploads] = await Promise.all([setting('teams_revealed'), setting('bingo_mode'), setting('uploads_mode')]);
  const soon: Tab[] = [];
  if (teams !== true) soon.push('crawl');
  if (parseBingoMode(bingo) === 'hidden') soon.push('bingo');
  if (parseUploadMode(uploads) === 'hidden') soon.push('photos');
  return soon;
}

// The tab bar with its "Soon" badges, read on each page load. Render it inside <Suspense>
// with a plain <TabBar> as the fallback.
export async function TabBarLoader({ active }: { active: Tab }) {
  await connection();
  // Zach sees only Plan and Me until the weekend starts.
  const hide: Tab[] = (await surpriseOf(await currentGuest())) === 'hidden' ? ['bingo', 'crawl', 'photos'] : [];
  return (
    <>
      <TabBar active={active} soon={await soonTabs()} hide={hide} />
      <HiddenTabsSync hide={hide} />
    </>
  );
}
