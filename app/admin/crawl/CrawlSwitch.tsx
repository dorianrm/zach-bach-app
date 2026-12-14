'use client';

import { useActionState } from 'react';
import { ModeSwitch } from '@/components/ModeSwitch';
import { useToast } from '@/components/Toast';
import type { CrawlMode } from '@/lib/crawl';
import { setCrawlMode, type AwardResult } from './actions';

const modes = [
  { value: 'hidden', label: 'Hidden', detail: 'Teams are hidden. Guests see "Teams are revealed after Friday dinner."' },
  { value: 'open', label: 'Open', detail: 'Teams are revealed. Guests see rosters and scores.' },
  { value: 'locked', label: 'Locked', detail: 'The crawl is over. Guests see the winner, and no points change.' },
] satisfies { value: CrawlMode; label: string; detail: string }[];

// The Crawl switch. Unlike Bingo and Photos, Locked can be refused (a tie at the top), so
// every answer shows as a toast.
export function CrawlSwitch({ current }: { current: CrawlMode }) {
  const toast = useToast();
  const [, action] = useActionState(async (prev: AwardResult, form: FormData) => {
    const result = await setCrawlMode(prev, form);
    toast(result);
    return result;
  }, {});
  return <ModeSwitch label="Crawl switch" choices={modes} current={current} action={action} quiet />;
}
