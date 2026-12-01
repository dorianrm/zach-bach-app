import { connection } from 'next/server';
import { db } from '@/lib/db';
import { parseUploadMode, uploadsSoon } from '@/lib/photos';
import { TabBar, type Tab } from './TabBar';

// The tabs Dorian has not opened yet. Each follows the switch that locks its page, so the
// badge and the page never disagree: Crawl until Reveal teams, Bingo until Open bingo,
// Photos until uploads open.
async function soonTabs(): Promise<Tab[]> {
  const { data, error } = await db()
    .from('settings')
    .select('key, value')
    .in('key', ['teams_revealed', 'bingo_open', 'uploads_mode']);
  if (error) throw error;
  const value = (key: string) => data.find((r) => r.key === key)?.value;
  const soon: Tab[] = [];
  if (value('teams_revealed') !== true) soon.push('crawl');
  if (value('bingo_open') !== true) soon.push('bingo');
  if (uploadsSoon(Date.now(), parseUploadMode(value('uploads_mode')))) soon.push('photos');
  return soon;
}

// The tab bar with its "Soon" badges, read on each page load. Render it inside <Suspense>
// with a plain <TabBar> as the fallback.
export async function TabBarLoader({ active }: { active: Tab }) {
  await connection();
  return <TabBar active={active} soon={await soonTabs()} />;
}
