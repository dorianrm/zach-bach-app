import { currentGuest } from '@/lib/auth';
import { surpriseOf } from '@/lib/groom';
import { sharedBingoWinners, sharedCrawlState } from '@/lib/poll-cache';
import { withTiming } from '@/lib/timing';

// Polled every 5 s by guest phones while the tab is visible. Joined guests only.
// Reading the session cookie makes this run per request, never at build time.
export function GET() {
  return withTiming(async () => {
    // All at once: the guest check does not hold up the data. Nothing is sent without a guest.
    const [me, crawl, bingoWinners] = await Promise.all([currentGuest(), sharedCrawlState(), sharedBingoWinners()]);
    if (!me) return Response.json({ error: 'Join first.' }, { status: 401 });
    // Zach has no Bingo or Crawl before the weekend, so nothing is sent to him.
    if ((await surpriseOf(me)) === 'hidden') return Response.json({ error: 'Not yet.' }, { status: 403 });
    return Response.json({ ...crawl, bingoWinners }, { headers: { 'Cache-Control': 'no-store' } });
  });
}
