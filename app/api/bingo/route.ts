import { currentGuest } from '@/lib/auth';
import { sharedBingo } from '@/lib/poll-cache';
import { withTiming } from '@/lib/timing';

const headers = { 'Cache-Control': 'no-store' };

// Polled every 5 s by the Bingo tab while it is visible: the switch, the winners, the
// blackout and "Who is close". Joined guests only. Reading the session cookie makes this run
// per request. While bingo is hidden it sends nothing else, so the network tab shows no names early.
export function GET() {
  return withTiming(async () => {
    if (!(await currentGuest())) return Response.json({ error: 'Join first.' }, { status: 401 });
    // While bingo is hidden, the copy holds nothing but the mode.
    return Response.json(await sharedBingo(), { headers });
  });
}
