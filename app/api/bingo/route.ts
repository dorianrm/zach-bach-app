import { currentGuest } from '@/lib/auth';
import { surpriseOf } from '@/lib/groom';
import { sharedBingo } from '@/lib/poll-cache';
import { withTiming } from '@/lib/timing';

const headers = { 'Cache-Control': 'no-store' };

// Polled every 5 s by the Bingo tab while it is visible: the switch, the winners, the
// blackout and "Who is close". Joined guests only. Reading the session cookie makes this run
// per request. While bingo is hidden it sends nothing else, so the network tab shows no names early.
export function GET() {
  return withTiming(async () => {
    // Both at once: the guest check does not hold up the data. Nothing is sent without a guest.
    const [me, bingo] = await Promise.all([currentGuest(), sharedBingo()]);
    if (!me) return Response.json({ error: 'Join first.' }, { status: 401 });
    // Zach has no Bingo or Crawl before the weekend, so nothing is sent to him.
    if ((await surpriseOf(me)) === 'hidden') return Response.json({ error: 'Not yet.' }, { status: 403 });
    // While bingo is hidden, the copy holds nothing but the mode.
    return Response.json(bingo, { headers });
  });
}
