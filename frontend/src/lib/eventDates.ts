import { summitStartDates } from '@/app/configConstants';
import type { SummitYear } from './databaseModels';
import { FIXED_LOCALE, UTC_CLOCK, formatDate, formatTime } from './zonedTime';

/** Every summit is a single block of this length. */
export const EVENT_DURATION_HOURS = 24;

export const eventStart = (year: SummitYear): Date => summitStartDates[year];

export const eventEnd = (year: SummitYear): Date =>
  new Date(eventStart(year).getTime() + EVENT_DURATION_HOURS * 60 * 60 * 1000);

/**
 * The days an event covers in UTC, e.g. `14 – 15 June 2027` or
 * `31 August – 1 September 2026`.
 *
 * Server-only: formatRange's spacing varies between ICU versions, so rendering
 * this in a client component could cause a hydration mismatch.
 */
export const formatEventDates = (
  year: SummitYear,
  month: 'long' | 'short' = 'long'
): string =>
  new Intl.DateTimeFormat(FIXED_LOCALE, {
    day: 'numeric',
    month,
    year: 'numeric',
    timeZone: 'UTC'
  }).formatRange(eventStart(year), eventEnd(year));

/** The day an event starts in UTC, e.g. `14 June 2027`. */
export const formatEventStartDay = (year: SummitYear): string =>
  formatDate(eventStart(year), UTC_CLOCK, {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

/** The time an event starts, e.g. `12:00 UTC`. */
export const formatEventStartTime = (year: SummitYear): string =>
  formatTime(eventStart(year), UTC_CLOCK, { withZoneName: true });
