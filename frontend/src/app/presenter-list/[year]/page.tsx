import { ListCard } from '@/Components/Layout/ListCard';
import { PersonDisplay } from '@/Components/PersonDisplay';
import { SectionHeading } from '@/Components/Typography';
import { getAcceptedPresenterIds, getPeople } from '@/lib/supabase/public';
import { CACHE_TAGS, cacheTagForPerson } from '@/lib/supabase/cacheTags';
import type { NextParams, satisfy } from '@/lib/NextTypes';
import { isSummitYear, summityears, SummitYear } from '@/lib/databaseModels';
import { cacheLife, cacheTag } from 'next/cache';
import { Route } from 'next';
import { redirect } from 'next/navigation';

type PageProps = {
  params: satisfy<NextParams, Promise<{ year: string }>>;
};

// Links to this page prefetch its content (prefetch={true}), so keep that
// prefetch on the static output. Otherwise the session read in the header's
// user menu would make each visible link a request-time render.
export const ensureStatic = 'prefetch';

// Prerender the known summit years at build time. Without this the [year]
// route is rendered on-demand, where the 'use cache' store is a per-instance
// in-memory LRU that doesn't persist across serverless requests — so every
// visit re-ran the DB query. Prerendering serves static HTML and lets the
// existing cacheTag/webhook revalidation refresh it via ISR.
export function generateStaticParams() {
  return summityears.map((year) => ({ year }));
}

const PresentersForYearPage = async (props: PageProps) => {
  // Validate the param outside the cached scope so the cache boundary only
  // ever sees a known SummitYear, and the redirect doesn't run inside cache.
  const { year } = await props.params;
  if (!isSummitYear(year)) {
    redirect('/presenter-list');
  }

  // No <Suspense>: the content is cached, so it is part of the prerendered HTML.
  // React would hold back a boundary this large and show its fallback first,
  // even though the content is already in the document.
  return <PresentersForYearPageContent year={year} />;
};

const nameSorter = (a: string, b: string) => a.localeCompare(b);

const PresentersForYearPageContent = async ({ year }: { year: SummitYear }) => {
  'use cache';
  cacheLife('publicContent');
  // Re-fetch when the set of accepted presenters for the year changes (the
  // webhook in /api/revalidate emits this tag on an acceptance change).
  cacheTag(`${CACHE_TAGS.acceptedPresenterIds}:${year}`);

  const presenterIds = await getAcceptedPresenterIds(year);
  // Per-person tags so a profile edit invalidates the year(s) they appear in.
  presenterIds.forEach((id) => cacheTag(cacheTagForPerson(id)));

  const peopleWithNames = (await getPeople(presenterIds))
    .filter((person) => person.firstName && person.lastName)
    .sort((a, b) => nameSorter(a.lastName, b.lastName));

  if (peopleWithNames.length === 0) {
    return (
      <>
        <SectionHeading>{year} Presenters</SectionHeading>
        <p className='py-4 text-center'>
          No presenters to show for {year} yet — check back soon.
        </p>
      </>
    );
  }

  const presenterElements = peopleWithNames.map(({ id, ...person }) => {
    return (
      <ListCard className='[&_p]:line-clamp-6' key={id}>
        <PersonDisplay
          {...person}
          pageLink={`/presenters/${id}` as Route}
          useDefaultIconImage
          stripContainer
        />
      </ListCard>
    );
  });

  return (
    <>
      <SectionHeading>{year} Presenters</SectionHeading>
      <div className='mx-4 flex flex-col space-y-2 pb-4'>
        {presenterElements}
      </div>
    </>
  );
};

export default PresentersForYearPage;
