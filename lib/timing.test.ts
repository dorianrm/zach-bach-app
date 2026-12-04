import { afterEach, describe, expect, it, vi } from 'vitest';
import { timedFetch, withTiming } from './timing';

const header = (response: Response) => response.headers.get('Server-Timing') ?? '';
const calls = (response: Response) => Number(/desc="(\d+) calls"/.exec(header(response))?.[1]);

afterEach(() => vi.unstubAllGlobals());

describe('withTiming', () => {
  it('counts every database call the handler makes, in parallel or not', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('[]')));
    const response = await withTiming(async () => {
      await timedFetch('https://db.test/a');
      await Promise.all([timedFetch('https://db.test/b'), timedFetch('https://db.test/c')]);
      return Response.json({ ok: true });
    });
    expect(calls(response)).toBe(3);
    expect(header(response)).toMatch(/^db;dur=\d+\.\d;desc="3 calls", total;dur=\d+\.\d$/);
  });

  it('keeps two requests apart when they overlap', async () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((done) => setTimeout(() => done(new Response('[]')), 5))));
    const one = withTiming(async () => {
      await timedFetch('https://db.test/a');
      return new Response('one');
    });
    const two = withTiming(async () => {
      await Promise.all([timedFetch('https://db.test/b'), timedFetch('https://db.test/c')]);
      return new Response('two');
    });
    const [a, b] = await Promise.all([one, two]);
    expect([calls(a), calls(b)]).toEqual([1, 2]);
  });

  it('still counts a call that fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('offline'))));
    const response = await withTiming(async () => {
      await timedFetch('https://db.test/a').catch(() => null);
      return new Response(null, { status: 503 });
    });
    expect(calls(response)).toBe(1);
  });
});

describe('timedFetch', () => {
  it('is plain fetch outside withTiming', async () => {
    const fetch = vi.fn(async () => new Response('ok'));
    vi.stubGlobal('fetch', fetch);
    expect(await (await timedFetch('https://db.test/a')).text()).toBe('ok');
    expect(fetch).toHaveBeenCalledOnce();
  });
});
