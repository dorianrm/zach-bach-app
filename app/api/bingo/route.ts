import { currentGuest } from '@/lib/auth';
import { bingoOpen, loadBingoBlackout, loadBingoProgress, loadBingoWinners } from '@/lib/bingo-card';

const headers = { 'Cache-Control': 'no-store' };

// Polled every 5 s by the Bingo tab while it is visible: the winners, the blackout and "Who is close".
// Joined guests only. Reading the session cookie makes this run per request. Before Dorian
// opens bingo it sends nothing else, so the network tab shows no names early.
export async function GET() {
  if (!(await currentGuest())) return Response.json({ error: 'Join first.' }, { status: 401 });
  if (!(await bingoOpen())) return Response.json({ open: false, winners: [], progress: [], blackout: null }, { headers });
  const [winners, progress, blackout] = await Promise.all([loadBingoWinners(), loadBingoProgress(), loadBingoBlackout()]);
  return Response.json({ open: true, winners, progress, blackout }, { headers });
}
