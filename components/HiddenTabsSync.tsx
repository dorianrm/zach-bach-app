'use client';

import { useEffect } from 'react';
import { setHiddenTabs } from '@/lib/hidden-tabs-store';
import type { Tab } from './TabBar';

// Hands the server's answer to the tab bar's memory, so the next page's fallback matches. Renders nothing.
export function HiddenTabsSync({ hide }: { hide: Tab[] }) {
  const key = hide.join();
  useEffect(() => setHiddenTabs(key ? (key.split(',') as Tab[]) : []), [key]);
  return null;
}
