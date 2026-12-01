import { currentGuest } from '@/lib/auth';
import { bingoMode, loadBingoBlackout, loadBingoProgress, loadBingoWinners } from '@/lib/bingo-card';

const headers = { 'Cache-Control': 'no-store' };

// Polled every 5 s by the Bingo tab while it is visible: the switch, the winners, the
// blackout and "Who is close". Joined guests only. Reading the session cookie makes this run
// per request. While bingo is hidden it sends nothing else, so the network tab shows no names early.
export async function GET() {
  if (!(await currentGuest())) return Response.json({ error: 'Join first.' }, { status: 401 });
  const mode = await bingoMode();
  if (mode === 'hidden') return Response.json({ mode, winners: [], progress: [], blackout: null }, { headers });
  const [winners, progress, blackout] = await Promise.all([loadBingoWinners(), loadBingoProgress(), loadBingoBlackout()]);
  return Response.json({ mode, winners, progress, blackout }, { headers });
}
