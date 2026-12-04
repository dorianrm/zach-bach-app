import { currentGuest } from '@/lib/auth';
import { sharedBingoWinners, sharedCrawlState } from '@/lib/poll-cache';
import { withTiming } from '@/lib/timing';

// Polled every 5 s by guest phones while the tab is visible. Joined guests only.
// Reading the session cookie makes this run per request, never at build time.
export function GET() {
  return withTiming(async () => {
    // All at once: the guest check does not hold up the data. Nothing is sent without a guest.
    const [me, crawl, bingoWinners] = await Promise.all([currentGuest(), sharedCrawlState(), sharedBingoWinners()]);
    if (!me) return Response.json({ error: 'Join first.' }, { status: 401 });
    return Response.json({ ...crawl, bingoWinners }, { headers: { 'Cache-Control': 'no-store' } });
  });
}
