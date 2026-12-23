import type { SummitYear } from '@/lib/databaseModels';

export const CAN_SUBMIT_PRESENTATION: boolean = false;

// When true, the submission form shows a "save as draft" checkbox.
// Setting this independently of CAN_SUBMIT_PRESENTATION lets you allow
// draft-saving while keeping final submissions closed (or vice-versa).
export const CAN_SUBMIT_DRAFT: boolean = false;

// Co-presenter accept/decline invite workflow. OFF = implicit acceptance (co-presenters
// added directly, no invite emails, no accept/decline route). The route + server actions
// are shipped but hard-gated; COPRESENTER_INVITE_KEY is intentionally left UNDEFINED while
// off (the verify path then fails closed). To enable: set a strong COPRESENTER_INVITE_KEY
// (openssl rand -hex 32), then flip this to true.
export const COPRESENTER_INVITE_WORKFLOW: boolean = false;

// Set to true once banner images for the current year (ticketYear) are ready to
// publish, and the imports at the top of src/app/media/page.tsx point at them.
export const MEDIA_BANNERS_AVAILABLE: boolean = false;

// Organizer voting on submitted presentations (/review-submissions). When false,
// the vote record stays visible (read-only) but the for/abstain/against buttons
// are hidden, so no new votes can be cast.
export const ORGANIZER_VOTING: boolean = false;

// Controls for which year the presentation-list defaults,
// and for which year the agenda is displayed.
// This should be updated once presentations are accepted for a given year.
export const currentDisplayYear: SummitYear = '2026';

// The year for which presentation submissions are currently open.
// Also the year named in emails about submissions and their outcome.
// Update before opening presentation submissions.
export const submissionsForYear: SummitYear = '2026';

// The year for which tickets are currently being issued.
// Also governs the homepage metadata,
// the event date in the site header,
// the year in account emails (login, registration, address changes),
// the OG image generation for the homepage,
// and the ICS file subject for the overall event.
// Update when effectively transitioning the site to reflect primarily a new event year.
// Needs a ticket_sequences row for the year (see the *_ticket_sequence.sql migrations).
export const ticketYear: SummitYear = '2027';

// Whether the agenda (/full-agenda, which shows currentDisplayYear) is the
// schedule of the event being promoted (ticketYear). Gates the menu entry and
// the presentation-list's pointer to the agenda. The page itself stays
// reachable at /full-agenda (and /agenda).
// Set by hand rather than derived from currentDisplayYear === ticketYear:
// presentations are accepted and listed before they are scheduled, and the
// agenda is blank until then. Set to true once the schedule is loaded.
export const AGENDA_IS_CURRENT: boolean = false;

// Cache-busting version for the generated ticket OG image (/api/ticket).
// It is not part of the signed data, so it does not affect token validation.
export const TICKET_DESIGN_VERSION = 1;

// Summit start dates (all events run 24 hours from 12:00 UTC).
// Sources: https://labviewwiki.org/wiki/GLA_Summit and year subpages.
// Keyed by every SummitYear, so adding a year to the enum forces an entry here.
// Month values are 0-based (5 -> June, 7 -> August).
export const summitStartDates: Record<SummitYear, Date> = {
  '2020': new Date(Date.UTC(2020, 10, 9, 12, 0, 0)), // 9 Nov 2020
  '2021': new Date(Date.UTC(2021, 10, 15, 12, 0, 0)), // 15 Nov 2021
  '2022': new Date(Date.UTC(2022, 10, 14, 12, 0, 0)), // 14 Nov 2022
  '2024': new Date(Date.UTC(2024, 2, 25, 12, 0, 0)), // 25 Mar 2024
  '2025': new Date(Date.UTC(2025, 5, 23, 12, 0, 0)), // 23 Jun 2025
  '2026': new Date(Date.UTC(2026, 7, 31, 12, 0, 0)), // 31 Aug 2026
  '2027': new Date(Date.UTC(2027, 5, 14, 12, 0, 0)) // 14 Jun 2027
};

// Start of the event that the site header, tickets, the event .ics file and the
// ticket image describe. The agenda uses summitStartDates[currentDisplayYear]
// instead, so announcing the next event does not shift the schedule still being
// displayed.
export const startDate = summitStartDates[ticketYear];

// Event-platform link for ticketYear, used as the URL/location of the event
// .ics file. Until the platform event exists this points at the website;
// replace it with e.g. 'https://app.events.ringcentral.com/events/gla-summit-2027/'.
export const eventUrl = 'https://www.glasummit.org/';
