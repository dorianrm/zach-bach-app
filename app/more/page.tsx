import { Suspense } from 'react';
import { PageShell } from '@/components/PageShell';
import { DayHeading } from '@/components/DayHeading';
import { PageTitle } from '@/components/PageTitle';
import { currentGuest, getSession } from '@/lib/auth';
import { organizerPages } from '@/lib/organizer';
import { isAdmin } from '@/lib/session';
import { JoinForm } from '../join/JoinForm';
import { joinOptions } from '../join/options';
import { LaunchChecklist } from './LaunchChecklist';
import { SignOut } from './SignOut';

const linkClass ='flex min-h-14 items-center rounded-xl bg-card px-4 text-base font-semibold text-link';

// Shortcuts to pages that have no tab of their own. Add new organizer pages here.
export default function MorePage() {
  return (
    <PageShell active="more">
      <section className="flex flex-col gap-4">
        {/* The same title as the other tabs. It does not depend on who is signed in, so it shows at once. */}
        <PageTitle eyebrow="Your account" title="Me" />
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
        <p className="text-[15px] text-body">Not signed in yet. Tap your name.</p>
        <JoinForm guests={await joinOptions(false)} next="/more" />
      </>
    );
  }

  return (
    <>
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
          <SignOut linkClass={linkClass} />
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
          <Suspense fallback={null}>
            <Launch />
          </Suspense>
        </div>
      )}
    </>
  );
}

// The launch checklist needs the 12-hour admin window, like every organizer page. Without it, a
// link asks for the admin PIN and comes back here.
async function Launch() {
  if (!isAdmin(await getSession())) {
    return (
      <a href="/admin?next=%2Fmore" className={linkClass}>
        Unlock the launch checklist
      </a>
    );
  }
  return <LaunchChecklist />;
}
