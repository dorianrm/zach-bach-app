import { currentGuest } from '@/lib/auth';
import { loadBingoBlackout, loadBingoProgress, loadBingoWinners } from '@/lib/bingo-card';

// Polled every 5 s by the Bingo tab while it is visible: the winners, the blackout and "Who is close".
// Joined guests only. Reading the session cookie makes this run per request.
export async function GET() {
  if (!(await currentGuest())) return Response.json({ error: 'Join first.' }, { status: 401 });
  const [winners, progress, blackout] = await Promise.all([loadBingoWinners(), loadBingoProgress(), loadBingoBlackout()]);
  return Response.json({ winners, progress, blackout }, { headers: { 'Cache-Control': 'no-store' } });
}
