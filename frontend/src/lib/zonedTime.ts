/**
 * Zone-aware date and time text, shared by everything that shows an instant.
 *
 * Every formatter takes a `Clock`: the time zone and locale to render against.
 * There are two kinds in practice:
 *
 * - `UTC_CLOCK` — UTC and a fixed `en-GB` locale. Its text is identical on any
 *   machine, in any process time zone, under any ICU build, which makes it the
 *   only clock that is safe for a server render, a prerendered or cached shell,
 *   and the client's hydration render.
 * - `viewerClock(preferredTimeZone)` — the runtime's own locale, in the given
 *   zone (e.g. a stored account preference) or, failing that, the runtime's
 *   default zone. In a browser that is the viewer's clock; it is client-only,
 *   for renders after hydration.
 *
 * `clockFor` picks between them from the hydration phase, so a component does
 * `clockFor(useIsHydrated() ? 'local' : 'utc', preference)`.
 *
 * Composite text (date + time, start – end) is joined by hand rather than
 * through ICU's combined patterns. Those patterns differ between ICU versions
 * (Node vs Chromium vs Firefox: thin space vs space in `formatRange`, ", " vs
 * " at " as en-GB's date-time joiner), which would be a hydration mismatch on
 * the UTC clock. `formatRange` also widens to full dates as soon as the two
 * ends fall on different local days — so a range crossing the viewer's
 * midnight would suddenly render as `8/31/2026, 23:00 – 9/1/2026, 00:00`
 * while its neighbours stayed `22:00 – 23:00`.
 */

/** Anything `new Date()` accepts as a single instant. */
export type Instant = Date | string | number;

/** The zone and locale text is rendered against. */
export type Clock = {
  /** IANA zone name. Omitted: the runtime's default zone. */
  readonly timeZone?: string;
  /** BCP 47 locale. Omitted: the runtime's default locale. */
  readonly locale?: string;
};

/**
 * Which phase a component is rendering in.
 *
 * - `utc`: the server render and the client's hydration render.
 * - `local`: every client render after hydration.
 */
export type RenderZone = 'utc' | 'local';

/** The locale `UTC_CLOCK` pins, so its text never depends on the machine. */
export const FIXED_LOCALE = 'en-GB';

/** Deterministic text, safe to render on the server and to hydrate against. */
export const UTC_CLOCK: Clock = Object.freeze({
  timeZone: 'UTC',
  locale: FIXED_LOCALE
});

/** Whether the runtime's ICU recognises `timeZone` as a zone. */
export const isValidTimeZone = (timeZone: string): boolean => {
  try {
    new Intl.DateTimeFormat(undefined, { timeZone });
    return true;
  } catch {
    return false;
  }
};

/**
 * The viewer's clock: their locale, in `preferredTimeZone` if one is given and
 * the runtime knows it, else the runtime's default zone.
 *
 * An unrecognised preference falls back rather than throwing. A stored
 * preference is data — it may predate an ICU update, or simply be wrong — and
 * a time rendered in the browser's zone is a far better outcome than a page
 * that fails to render.
 */
export const viewerClock = (preferredTimeZone?: string | null): Clock =>
  preferredTimeZone && isValidTimeZone(preferredTimeZone)
    ? { timeZone: preferredTimeZone }
    : {};

/**
 * The clock for a render phase. A preferred zone only applies after hydration:
 * the server render must match the hydration render, and a cached or
 * prerendered shell cannot know whose preference to use.
 */
export const clockFor = (
  zone: RenderZone,
  preferredTimeZone?: string | null
): Clock => (zone === 'utc' ? UTC_CLOCK : viewerClock(preferredTimeZone));

/**
 * Built per call, deliberately not cached: a clock that leaves its zone or
 * locale to the runtime would have that default frozen into a cached
 * formatter at first use, and go on rendering it after the default changed.
 */
const formatterFor = (
  clock: Clock,
  options: Intl.DateTimeFormatOptions
): Intl.DateTimeFormat =>
  new Intl.DateTimeFormat(clock.locale, {
    ...options,
    timeZone: clock.timeZone
  });

const toDate = (instant: Instant): Date =>
  instant instanceof Date ? instant : new Date(instant);

/** The date fields a caller may ask for alongside (or instead of) a time. */
export type DateFormat = Pick<
  Intl.DateTimeFormatOptions,
  'weekday' | 'year' | 'month' | 'day'
>;

export type TimeFormat = {
  /** 12-hour clock. Omitted: 24-hour (`h23`), whatever the locale prefers. */
  use12Hour?: boolean;
  /** Append the short zone name, e.g. `UTC`, `GMT+13`, `PDT`. */
  withZoneName?: boolean;
};

export type DateTimeFormat = TimeFormat & {
  /** Date fields to prefix the time with. Omitted or empty: time only. */
  dateFormat?: DateFormat;
};

export type RangeFormat = DateTimeFormat & {
  /** Placed between the two ends. Default `' – '`. */
  separator?: string;
};

const timeOptions = (opts: TimeFormat): Intl.DateTimeFormatOptions => ({
  hour: '2-digit',
  minute: '2-digit',
  // When set, `hour12` takes precedence over `hourCycle`.
  hour12: opts.use12Hour,
  hourCycle: 'h23',
  timeZoneName: opts.withZoneName ? 'short' : undefined
});

const hasDate = (
  dateFormat: DateFormat | undefined
): dateFormat is DateFormat =>
  !!dateFormat && Object.values(dateFormat).some((v) => v !== undefined);

/** A time of day, e.g. `13:00` or `13:00 UTC`. */
export const formatTime = (
  instant: Instant,
  clock: Clock,
  opts: TimeFormat = {}
): string => formatterFor(clock, timeOptions(opts)).format(toDate(instant));

/** A date alone, e.g. `Monday 31 August` for `{ weekday: 'long', day: 'numeric', month: 'long' }`. */
export const formatDate = (
  instant: Instant,
  clock: Clock,
  dateFormat: DateFormat
): string => formatterFor(clock, dateFormat).format(toDate(instant));

/** A time, prefixed by the date when `dateFormat` asks for one: `26 March 2024, 02:00 UTC`. */
export const formatDateTime = (
  instant: Instant,
  clock: Clock,
  opts: DateTimeFormat = {}
): string => {
  const time = formatTime(instant, clock, opts);
  return hasDate(opts.dateFormat)
    ? `${formatDate(instant, clock, opts.dateFormat)}, ${time}`
    : time;
};

/**
 * A span of time, e.g. `02:00 – 02:45 UTC` or `25 Mar, 23:30 – 26 Mar, 00:15 UTC`.
 *
 * The zone name, if asked for, appears once, after the end. The date, if asked
 * for, prefixes the start, and is repeated on the end only when the end falls
 * on a different calendar day *in this clock*. Without a `dateFormat`, every
 * range is the same shape whether or not it crosses midnight.
 */
export const formatTimeRange = (
  start: Instant,
  end: Instant,
  clock: Clock,
  opts: RangeFormat = {}
): string => {
  const { separator = ' – ', withZoneName, ...rest } = opts;
  const startText = formatDateTime(start, clock, rest);
  const endText = isSameDay(start, end, clock)
    ? formatTime(end, clock, { use12Hour: rest.use12Hour, withZoneName })
    : formatDateTime(end, clock, { ...rest, withZoneName });
  return `${startText}${separator}${endText}`;
};

/**
 * The calendar day an instant falls on in a clock's zone, as `YYYY-MM-DD`.
 *
 * Always Gregorian with Latin digits, whatever the clock's locale: this is a
 * key for comparison, not text for display.
 */
export const dayKey = (instant: Instant, clock: Clock): string => {
  const parts = formatterFor(
    { timeZone: clock.timeZone, locale: 'en-US' },
    {
      calendar: 'gregory',
      numberingSystem: 'latn',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }
  ).formatToParts(toDate(instant));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
};

/** Whether two instants fall on the same calendar day in a clock's zone. */
export const isSameDay = (a: Instant, b: Instant, clock: Clock): boolean =>
  dayKey(a, clock) === dayKey(b, clock);

/** The IANA zone a clock actually renders in, with the runtime default resolved. */
export const resolvedTimeZone = (clock: Clock): string =>
  formatterFor(clock, {}).resolvedOptions().timeZone;

const UTC_ZONE_NAMES = new Set([
  'UTC',
  'Etc/UTC',
  'Etc/GMT',
  'GMT',
  'Etc/UCT',
  'UCT',
  'Etc/Universal',
  'Universal',
  'Etc/Zulu',
  'Zulu'
]);

/**
 * Whether a clock renders in UTC — e.g. so a second, explicitly-UTC line can be
 * left out when it would only repeat the first. A zone that merely sits at
 * +00:00 for part of the year (London in winter) is not UTC.
 */
export const isUtcClock = (clock: Clock): boolean =>
  UTC_ZONE_NAMES.has(resolvedTimeZone(clock));

/**
 * The short zone name at a given instant, e.g. `GMT+9`, `BST`, `UTC`.
 * `reference` matters across DST: the same zone is `GMT` in January and `BST`
 * in July.
 */
export const timeZoneLabel = (
  clock: Clock,
  reference: Instant = new Date()
): string =>
  formatterFor(clock, { timeZoneName: 'short' })
    .formatToParts(toDate(reference))
    .find((part) => part.type === 'timeZoneName')?.value ??
  resolvedTimeZone(clock);
