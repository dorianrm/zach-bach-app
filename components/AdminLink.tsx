import type { OrganizerPage } from '@/lib/organizer';

// A small gear beside a tab's page title: one tap to that tab's admin page. Pages pass `page`
// only for the organizer (adminPageFor), so guests get nothing. The admin page asks for the
// PIN again if the 12-hour window has closed.
export function AdminLink({ page }: { page?: OrganizerPage }) {
  if (!page) return null;
  return (
    <a
      href={page.href}
      aria-label={page.label}
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted ring-1 ring-line ring-inset no-underline transition active:scale-90"
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
        <path d="M10.3 4.3c.4-1.8 3-1.8 3.4 0a1.7 1.7 0 0 0 2.6 1.1c1.5-.9 3.3.8 2.3 2.4a1.7 1.7 0 0 0 1.1 2.5c1.8.4 1.8 3 0 3.4a1.7 1.7 0 0 0-1.1 2.6c.9 1.5-.8 3.3-2.4 2.3a1.7 1.7 0 0 0-2.5 1.1c-.4 1.8-3 1.8-3.4 0a1.7 1.7 0 0 0-2.6-1.1c-1.5.9-3.3-.8-2.3-2.4a1.7 1.7 0 0 0-1.1-2.5c-1.8-.4-1.8-3 0-3.4a1.7 1.7 0 0 0 1.1-2.6c-.9-1.5.8-3.3 2.4-2.3a1.7 1.7 0 0 0 2.5-1.1z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    </a>
  );
}
