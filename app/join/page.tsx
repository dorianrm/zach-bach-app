import { Suspense } from 'react';
import { PageShell } from '@/components/PageShell';
import { PageTitle } from '@/components/PageTitle';
import { currentGuest, safeNext } from '@/lib/auth';
import { JoinForm } from './JoinForm';
import { joinOptions } from './options';

export default function JoinPage({ searchParams }: PageProps<'/join'>) {
  return (
    <PageShell active="more">
      <section className="flex flex-col gap-4">
        <PageTitle eyebrow="Who are you?" title="Sign in" />
        <Suspense fallback={<p className="text-[15px] text-muted">Loading the guest list…</p>}>
          <JoinContent searchParams={searchParams} />
        </Suspense>
      </section>
    </PageShell>
  );
}

async function JoinContent({ searchParams }: Pick<PageProps<'/join'>, 'searchParams'>) {
  const next = safeNext((await searchParams).next);
  const me = await currentGuest();
  // Switching to yourself makes no sense, so a signed-in phone does not see its own name.
  const guests = (await joinOptions(me !== null)).filter((g) => g.id !== me?.id);

  return (
    <>
      {me && (
        <p className="text-[15px] text-body">
          You are signed in as <span className="font-semibold text-text">{me.name}</span>.{' '}
          <a href={next} className="text-link">
            Continue
          </a>
        </p>
      )}
      <JoinForm guests={guests} next={next} />
    </>
  );
}
