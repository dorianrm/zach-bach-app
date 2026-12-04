import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import { bingoMode, loadBingoBlackout, loadBingoProgress, loadBingoWinners, type BingoProgress, type BingoWinner } from './bingo-card';
import type { BingoMode } from './bingo';
import { crawlState, type CrawlState } from './crawl';

// What guest phones poll every 5 s (/api/state, /api/bingo). It is the same for every guest, so
// one database read serves every phone on the same Vercel instance for up to 2 s, instead of
// one read per phone per poll. That keeps Supabase egress and calls flat as more guests join.
//
// - revalidate 1: after 1 s, the next poll gets the stored copy and a fresh read starts behind it.
// - expire 2: a copy older than 2 s is never sent. The poll waits for a fresh read instead.
// So a guest sees a change at most about 2 s later than without the cache, on top of the poll.
//
// The cache lives in each instance's memory (the default `use cache`). No Vercel Runtime Cache,
// so no quota and no extra network trip. The organizer's actions call updateTag() with these
// tags, so the instance that ran the action drops its copy at once. Other instances catch up
// within 2 s.
//
// The guest check (currentGuest) stays outside, in the route: these copies hold no per-guest data.

export const CRAWL_TAG = 'poll:crawl';
export const BINGO_TAG = 'poll:bingo';

// E2E_NO_POLL_CACHE is set only by the Playwright test server: tests write to the database
// directly and read the result right after, which a 2 s copy would hide. Never set it in Vercel.
const enabled = () => process.env.E2E_NO_POLL_CACHE !== '1';

export type BingoSnapshot = {
  mode: BingoMode;
  winners: BingoWinner[];
  progress: BingoProgress[];
  blackout: string | null;
};

export function sharedCrawlState(): Promise<CrawlState> {
  return enabled() ? cachedCrawlState() : crawlState();
}

// For /api/bingo. "Who is close" and the blackout only while bingo is not Hidden.
export function sharedBingo(): Promise<BingoSnapshot> {
  return enabled() ? cachedBingo() : loadBingo();
}

// For /api/state, which needs only the winners. Its own copy, so a poll that misses the cache
// does not also load "Who is close".
export function sharedBingoWinners(): Promise<BingoWinner[]> {
  return enabled() ? cachedBingoWinners() : loadBingoWinners();
}

async function cachedCrawlState(): Promise<CrawlState> {
  'use cache';
  cacheLife({ revalidate: 1, expire: 2 });
  cacheTag(CRAWL_TAG);
  return crawlState();
}

async function cachedBingo(): Promise<BingoSnapshot> {
  'use cache';
  cacheLife({ revalidate: 1, expire: 2 });
  cacheTag(BINGO_TAG);
  return loadBingo();
}

async function cachedBingoWinners(): Promise<BingoWinner[]> {
  'use cache';
  cacheLife({ revalidate: 1, expire: 2 });
  cacheTag(BINGO_TAG);
  return loadBingoWinners();
}

async function loadBingo(): Promise<BingoSnapshot> {
  const mode = await bingoMode();
  if (mode === 'hidden') return { mode, winners: [], progress: [], blackout: null };
  const [winners, progress, blackout] = await Promise.all([loadBingoWinners(), loadBingoProgress(), loadBingoBlackout()]);
  return { mode, winners, progress, blackout };
}
