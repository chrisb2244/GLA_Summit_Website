import { NextRequest, NextResponse } from 'next/server';
import { updateSession } from './lib/supabase/middlewareUpdater';

// Second arg is "event: NextFetchEvent"
export async function proxy(request: NextRequest) {
  if (process.env.NEXT_PUBLIC_MAINTENANCE_MODE === 'true') {
    return NextResponse.redirect('/');
  }

  const { response, user, supabase } = await updateSession(request);
  const targetPath = request.nextUrl.pathname;

  // /logs only needs a login here: its own allow-list is log_viewers, which the
  // page checks. A log viewer isn't necessarily an organizer.
  const pathsRequiringLogin = ['/my-profile', '/my-presentations', '/logs'];
  const pathsRequiringOrganizer = ['/review-submissions'];
  const pathsRequiringSomeAuth = [
    ...pathsRequiringLogin,
    ...pathsRequiringOrganizer
  ];

  if (!pathsRequiringSomeAuth.includes(targetPath)) {
    // public page
    return response;
  }

  // const user = session?.user;
  if (user === null || typeof user === 'undefined') {
    return NextResponse.rewrite(new URL('/login-required', request.url));
  }

  if (!pathsRequiringOrganizer.includes(targetPath)) {
    // required login but no requirement for organizer
    return response;
  }

  // `count` is null unless requested, and also on an error: deny in that case.
  const { count: organizerCount } = await supabase
    .from('organizers')
    .select('id', { head: true, count: 'exact' })
    .eq('id', user.id);
  if ((organizerCount ?? 0) === 0) {
    const denied = NextResponse.redirect(
      new URL('/access-denied', request.url)
    );
    // Keep any session cookies refreshed by updateSession. Dropping them would
    // leave the browser with a used refresh token, and so log the user out.
    response.cookies.getAll().forEach((cookie) => denied.cookies.set(cookie));
    return denied;
  }

  // is organizer, required organizer
  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - _next/data (json file for presentations)
     * - favicon.ico (favicon file)
     */
    {
      source:
        '/((?!_next/static|_next/image|_next/data|favicon.ico|media/GLA-logo|media/privacypolicy|icon.ico).*)',
      // Exclude prefetches from next/link
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' }
      ]
    }
  ]
};
