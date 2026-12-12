'use client';

import { useIsHydrated } from './useIsHydrated';
import {
  UTC_CLOCK,
  clockFor,
  formatDateTime,
  formatTimeRange,
  isUtcClock,
  type Clock,
  type DateFormat,
  type RenderZone
} from '@/lib/zonedTime';

type TimeValue = string | null | { start: string; end: string };

type TimestampSpanProps = {
  utcValue: TimeValue;
  displayUTC?: boolean;
  use12Hour?: boolean;
  dateFormat?: DateFormat;
  /**
   * IANA zone to show the time in once hydrated, e.g. an account's stored
   * preference. Omitted, null, or not a zone the browser knows: the viewer's
   * own zone. The server and hydration renders are UTC regardless.
   */
  timeZone?: string | null;
};

/**
 * Which clock a time is rendered against.
 *
 * - `utc`: the server render (and therefore any prerendered/cached shell) and
 *   the client's hydration render. Pinned to UTC + `en-GB` so the text is
 *   identical whichever machine, timezone, or ICU build produced it.
 * - `local`: every client render after hydration, in the viewer's own (or the
 *   given) timezone and locale.
 */
export type TimestampZone = RenderZone;

type FormatOptions = Pick<TimestampSpanProps, 'use12Hour' | 'dateFormat'>;

/** A timestamp or range as text on `clock`, always naming the zone. */
export const formatTimestamp = (
  value: TimeValue,
  clock: Clock,
  opts: FormatOptions = {}
) => {
  if (value === null) return '';
  const format = { ...opts, withZoneName: true };
  return typeof value === 'object'
    ? formatTimeRange(value.start, value.end, clock, format)
    : formatDateTime(value, clock, format);
};

export const TimestampSpan = (props: TimestampSpanProps) => {
  const { utcValue, displayUTC, use12Hour, dateFormat, timeZone } = props;
  const zone: TimestampZone = useIsHydrated() ? 'local' : 'utc';
  const clock = clockFor(zone, timeZone);
  const opts = { use12Hour, dateFormat };

  const viewerIsUtc = zone === 'utc' || isUtcClock(clock);
  const iso =
    utcValue === null
      ? undefined
      : typeof utcValue === 'object'
        ? utcValue.start
        : utcValue;

  return (
    // `data-zone` exposes which render is on screen, so tests can assert the
    // server/hydration text and the post-hydration local text separately.
    <span className='flex flex-col italic' data-zone={zone}>
      <time dateTime={iso}>{formatTimestamp(utcValue, clock, opts)}</time>
      {displayUTC && !viewerIsUtc ? (
        <time dateTime={iso}>{formatTimestamp(utcValue, UTC_CLOCK, opts)}</time>
      ) : null}
    </span>
  );
};
