import { expect, test, type APIResponse } from '@playwright/test';
import { giveFullLine, resetBingo, resetCrawl, resetPins, setBingoMode, setTeamsRevealed } from './db';
import { enter, signIn } from './helpers';

// The API routes send Server-Timing (lib/timing.ts), so each speed change can be measured on the
// live site. The call counts are written to the test report: they do not depend on the network,
// so they are the numbers to compare in docs/performance.md.

const TIMING = /^db;dur=\d+\.\d;desc="(\d+) calls", total;dur=\d+\.\d$/;

function dbCalls(res: APIResponse, label: string): number {
  const header = res.headers()['server-timing'] ?? '';
  expect(header, label).toMatch(TIMING);
  const calls = Number(TIMING.exec(header)![1]);
  test.info().annotations.push({ type: 'db calls', description: `${label}: ${calls}` });
  return calls;
}

test.beforeEach(async () => {
  await Promise.all([resetPins(), resetCrawl(), resetBingo()]);
});

test('the polled API routes report their database calls', { tag: '@one-device' }, async ({ page, request }) => {
  expect(dbCalls(await request.get('/api/health'), '/api/health')).toBe(1);

  await enter(page);
  // A refused poll still reports. Its data read starts alongside the guest check, and is dropped.
  const refused = await page.request.get('/api/state');
  expect(refused.status()).toBe(401);
  dbCalls(refused, '/api/state, signed out');

  await signIn(page, 'Alex Weirth');
  await setBingoMode('hidden');
  dbCalls(await page.request.get('/api/state'), '/api/state, before the reveal');
  dbCalls(await page.request.get('/api/bingo'), '/api/bingo, hidden');

  await Promise.all([setTeamsRevealed(true), setBingoMode('open'), giveFullLine('Benjamin Burton')]);
  dbCalls(await page.request.get('/api/state'), '/api/state, after the reveal');
  dbCalls(await page.request.get('/api/bingo'), '/api/bingo, open');
});
