// The four parts of Crawl admin, picked with ?tab=. A link, not page state, so a reload or
// a server action's refresh keeps Dorian on the same tab.
export const CRAWL_TABS = [
  { id: 'live', label: 'Live' },
  { id: 'route', label: 'Route' },
  { id: 'teams', label: 'Teams' },
  { id: 'scores', label: 'Scores' },
] as const;
export type CrawlTab = (typeof CRAWL_TABS)[number]['id'];

export const toTab = (value: unknown): CrawlTab => CRAWL_TABS.find((t) => t.id === value)?.id ?? 'live';
export const tabHref = (tab: CrawlTab) => (tab === 'live' ? '/admin/crawl' : `/admin/crawl?tab=${tab}`);

export function CrawlTabs({ current }: { current: CrawlTab }) {
  return (
    <nav aria-label="Crawl admin sections">
      <ul className="grid grid-flow-col auto-cols-fr gap-1 rounded-full border border-line bg-bar p-1">
        {CRAWL_TABS.map((t) => (
          <li key={t.id}>
            <a
              href={tabHref(t.id)}
              aria-current={t.id === current ? 'page' : undefined}
              className={`flex min-h-11 items-center justify-center rounded-full px-2 text-sm font-semibold no-underline transition active:scale-[0.97] ${
                t.id === current ? 'bg-highlight text-on-highlight' : 'text-link'
              }`}
            >
              {t.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
