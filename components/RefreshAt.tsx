'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

// Reloads the page's server data at each given time (ms since epoch) and when the phone wakes
// up. Zach's Plan needs it: the server decides what he may see, and that changes as the
// weekend starts and as each event starts and ends. Renders nothing.
export function RefreshAt({ times }: { times: number[] }) {
  const router = useRouter();
  const key = times.join(',');
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      const next = Math.min(...key.split(',').map(Number).filter((t) => t > Date.now()));
      if (!Number.isFinite(next)) return;
      // One second late, so the server clock has passed the time too. Capped: a timer over about 24 days fires at once.
      timer = setTimeout(() => {
        router.refresh();
        schedule();
      }, Math.min(next - Date.now() + 1000, 2 ** 31 - 1));
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') router.refresh();
    };
    schedule();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [key, router]);
  return null;
}
