import {
  Presentation,
  PresentationDisplay
} from '@/Components/Layout/PresentationDisplay';
import { getPresentationIds } from '@/lib/databaseFunctions';
import { createServerClient } from '@/lib/supabaseServer';
import { connection } from 'next/server';
import { calculateSchedule } from '@/lib/utils';
import type { Metadata, NextPage } from 'next';
import { notFound } from 'next/navigation';
import { redirect } from 'next/navigation';
import { getPanelLink } from '@/app/panels/panelLinks';
import {
  getCachedPublicPresentation,
  getCachedVideoLink,
  getPeople
} from '@/lib/supabase/public';
import { getPeople_Authed } from '@/lib/supabase/authorized';
import type { NextParams, satisfy } from '@/lib/NextTypes';
import { buildOpenGraph } from '@/app/sharedMetadata';
import { Suspense } from 'react';

type PageProps = {
  params: satisfy<
    NextParams,
    Promise<{
      id: string;
    }>
  >;
};

// Links to this page prefetch its content (prefetch={true}), so keep that
// prefetch on the static output. Otherwise the session read in the header's
// user menu would make each visible link a request-time render.
export const ensureStatic = 'prefetch';

export async function generateStaticParams(): Promise<{ id: string }[]> {
  const ids = await getPresentationIds();
  return ids.length > 0 ? ids : [{ id: '__placeholder__' }];
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const { id } = await props.params;
  try {
    const title = (await getCachedPublicPresentation(id)).title;
    const url = `/presentations/${id}`;
    return {
      title,
      alternates: { canonical: url },
      openGraph: buildOpenGraph({ title, url })
    };
  } catch {
    return {};
  }
}

const PresentationPage: NextPage<PageProps> = async (props) => {
  const { id } = await props.params;
  if (id === '__placeholder__') {
    notFound();
  }

  // A public presentation is cached, so it renders straight into the prerendered
  // HTML. Inside a <Suspense>, React would hold back a long one and show the
  // fallback first, even though the content is already in the document.
  const isPublic = await getCachedPublicPresentation(id).then(
    () => true,
    () => false
  );
  if (isPublic) {
    return <PresentationPageContent id={id} />;
  }

  // Not public: this needs the viewer's session, so it streams at request time.
  // The content looks for a public presentation again, because this shell can be
  // reused after the presentation has been accepted.
  return (
    <Suspense fallback={<p>Loading presentation...</p>}>
      <PresentationPageContent id={id} />
    </Suspense>
  );
};

const PresentationPageContent = async ({ id: pId }: { id: string }) => {
  type PresentationReturn =
    | {
        redirect: {
          destination: string;
        };
      }
    | (Presentation & { redirect?: undefined });

  let presentation: PresentationReturn;
  try {
    const data = await getCachedPublicPresentation(pId);

    const type = data.presentation_type;
    if (type === 'panel') {
      presentation = {
        redirect: {
          destination: getPanelLink(data.title)
        }
      };
    } else {
      const presenters = (await getPeople(data.all_presenters)).map((p) => {
        return { ...p, pageLink: `/presenters/${p.id}` };
      });

      const schedule = calculateSchedule(type, data.scheduled_for);

      presentation = {
        title: data.title,
        abstract: data.abstract,
        speakers: presenters,
        speakerNames: data.all_presenters_names,
        ...schedule
      };
    }
  } catch (err) {
    // Not returned by getPublicPresentations.
    // Request-time only: the session-bound client's queries run auth-js's
    // Date.now() expiry check, which Next forbids mid-prerender (see getUser).
    await connection();
    const supabaseLoggedIn = await createServerClient();
    const { data, error } = await supabaseLoggedIn
      .rpc('get_my_submissions')
      .eq('presentation_id', pId)
      .select('*')
      .maybeSingle();
    if (error || data === null) {
      console.error('Presentation lookup failed', { err, error });
      notFound();
    }

    const scheduledFor = null;
    const allPresenterNames = data.all_firstnames.map((fName, idx) => {
      return `${fName} ${data.all_lastnames[idx]}`;
    });
    presentation = {
      title: data.title,
      abstract: data.abstract,
      speakers: await getPeople_Authed(
        data.all_presenters_ids,
        supabaseLoggedIn
      ),
      speakerNames: allPresenterNames,
      ...calculateSchedule(data.presentation_type, scheduledFor),
      isPrivate: true
    };
  }

  if (typeof presentation.redirect != 'undefined') {
    redirect(presentation.redirect.destination);
  } else {
    const videoLink = await getCachedVideoLink(pId);
    return (
      <PresentationDisplay
        presentationId={pId}
        presentation={presentation}
        withFavouritesButton={false}
        videoLink={videoLink}
      />
    );
  }
};

export default PresentationPage;
