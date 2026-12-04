import { Suspense } from 'react';
import { PageShell } from '@/components/PageShell';
import { DayHeading } from '@/components/DayHeading';
import { currentGuest } from '@/lib/auth';
import { organizerPages } from '@/lib/organizer';
import { JoinForm } from '../join/JoinForm';
import { joinOptions } from '../join/options';
import { signOut } from './actions';

// The heading depends on who is signed in, so it renders inside Suspense with the rest.
const headingClass = 'text-[13px] font-semibold uppercase tracking-[0.16em] text-muted';
const linkClass ='flex min-h-14 items-center rounded-xl bg-card px-[18px] text-base font-semibold text-link';

// Shortcuts to pages that have no tab of their own. Add new organizer pages here.
export default function MorePage() {
  return (
    <PageShell active="more">
      <section className="flex flex-col gap-4">
        <Suspense fallback={<p className="text-[15px] text-muted">Loading…</p>}>
          <MoreLinks />
        </Suspense>
      </section>
    </PageShell>
  );
}

async function MoreLinks() {
  const me = await currentGuest();

  // Signed out: the name grid sits right here, so joining is one tap from the tab.
  if (!me) {
    return (
      <>
        <h2 className={headingClass}>Who are you?</h2>
        <p className="text-[15px] text-body">Not signed in yet. Tap your name.</p>
        <JoinForm guests={await joinOptions(false)} next="/more" />
      </>
    );
  }

  return (
    <>
      <h2 className={headingClass}>Me</h2>
      <p className="text-[15px] text-body">
        Signed in as <span className="font-semibold text-text">{me.name}</span>.
      </p>
      <ul className="flex flex-col gap-3">
        {/* The admin PIN lives in Vercel env, so the organizer has no Change PIN. */}
        {!me.isAdmin && (
          <li>
            <a href="/more/pin" className={linkClass}>
              Change PIN
            </a>
          </li>
        )}
        <li>
          <a href="/join" className={linkClass}>
            Switch guest
          </a>
        </li>
        <li>
          <form action={signOut}>
            <button type="submit" className={`${linkClass} w-full`}>
              Sign out
            </button>
          </form>
        </li>
      </ul>
      {/* Only the organizer sees this section. Each page checks again on the server. */}
      {me.isAdmin && (
        <div className="flex flex-col gap-3 pt-2">
          <DayHeading>Organizer</DayHeading>
          <ul className="flex flex-col gap-3">
            {organizerPages.map((p) => (
              <li key={p.href}>
                <a href={p.href} className={linkClass}>
                  {p.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
