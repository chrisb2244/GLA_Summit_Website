import { describe, expect, it } from 'vitest';
import {
  UTC_CLOCK,
  clockFor,
  dayKey,
  formatDate,
  formatDateTime,
  formatTime,
  formatTimeRange,
  isSameDay,
  isUtcClock,
  isValidTimeZone,
  resolvedTimeZone,
  timeZoneLabel,
  viewerClock,
  type Clock
} from './zonedTime';

// Seeded presentation: 2024-03-26T02:00Z, 45 minutes.
const START = '2024-03-26T02:00:00+00:00';
const END = '2024-03-26T02:45:00+00:00';

/** A viewer clock with the locale pinned, so assertions do not depend on the test machine. */
const clockIn = (timeZone: string, locale = 'en-GB'): Clock => ({
  timeZone,
  locale
});

/**
 * Run `fn` with the process in another default zone. Node re-reads `TZ` when
 * it is assigned, so this is how "whatever zone the server happens to be in" is
 * exercised.
 */
const withProcessTimeZone = <T>(timeZone: string, fn: () => T): T => {
  const previous = process.env.TZ;
  process.env.TZ = timeZone;
  try {
    return fn();
  } finally {
    if (previous === undefined) {
      delete process.env.TZ;
    } else {
      process.env.TZ = previous;
    }
  }
};

describe('UTC_CLOCK', () => {
  // The utc clock is what the server/prerender emits and what hydration must
  // reproduce, so it has to be fixed text — independent of the process TZ.
  it('formats a single time with the zone name', () => {
    expect(formatTime(START, UTC_CLOCK, { withZoneName: true })).toBe(
      '02:00 UTC'
    );
  });

  it('renders the same text whatever zone the process is in', () => {
    const inAuckland = withProcessTimeZone('Pacific/Auckland', () =>
      formatTimeRange(START, END, UTC_CLOCK, { withZoneName: true })
    );
    const inLosAngeles = withProcessTimeZone('America/Los_Angeles', () =>
      formatTimeRange(START, END, UTC_CLOCK, { withZoneName: true })
    );
    const expected = '02:00 – 02:45 UTC';
    expect(inAuckland).toBe(expected);
    expect(inLosAngeles).toBe(expected);
  });

  it('is frozen, so no caller can repoint it', () => {
    expect(Object.isFrozen(UTC_CLOCK)).toBe(true);
  });
});

describe('formatTimeRange', () => {
  it('joins a same-day range by hand with one zone name', () => {
    expect(
      formatTimeRange(START, END, UTC_CLOCK, {
        withZoneName: true,
        dateFormat: { day: '2-digit', month: 'long', year: 'numeric' }
      })
    ).toBe('26 March 2024, 02:00 – 02:45 UTC');
  });

  it('repeats the date for a range crossing midnight', () => {
    expect(
      formatTimeRange(
        '2024-03-25T23:30:00Z',
        '2024-03-26T00:15:00Z',
        UTC_CLOCK,
        { withZoneName: true, dateFormat: { day: '2-digit', month: 'short' } }
      )
    ).toBe('25 Mar, 23:30 – 26 Mar, 00:15 UTC');
  });

  it('keeps a time-only range the same shape across local midnight', () => {
    const london = clockIn('Europe/London');
    expect(
      formatTimeRange('2026-08-31T22:00:00Z', '2026-08-31T23:00:00Z', london)
    ).toBe('23:00 – 00:00');
    expect(
      formatTimeRange('2026-08-31T21:00:00Z', '2026-08-31T22:00:00Z', london)
    ).toBe('22:00 – 23:00');
  });

  it('decides whether the day changed in the clock’s zone, not in UTC', () => {
    // 10:30–11:30 UTC is one UTC day, but straddles midnight in Auckland (+13).
    expect(
      formatTimeRange(
        '2024-03-26T10:30:00Z',
        '2024-03-26T11:30:00Z',
        clockIn('Pacific/Auckland'),
        { dateFormat: { day: 'numeric', month: 'short' } }
      )
    ).toBe('26 Mar, 23:30 – 27 Mar, 00:30');
  });

  it('accepts a custom separator', () => {
    expect(formatTimeRange(START, END, UTC_CLOCK, { separator: '–' })).toBe(
      '02:00–02:45'
    );
  });
});

describe('a caller-provided time zone', () => {
  it('renders in that zone rather than the process zone', () => {
    const text = withProcessTimeZone('America/Los_Angeles', () =>
      formatTimeRange(START, END, clockIn('Pacific/Auckland'))
    );
    expect(text).toBe('15:00 – 15:45');
  });

  it('carries the calendar day of that zone', () => {
    expect(
      formatDateTime(START, clockIn('America/Los_Angeles'), {
        dateFormat: { day: 'numeric', month: 'long' }
      })
    ).toBe('25 March, 19:00');
  });

  it('formats a date alone, weekday included', () => {
    expect(
      formatDate(START, clockIn('Asia/Tokyo'), {
        weekday: 'long',
        day: 'numeric',
        month: 'long'
      })
    ).toBe('Tuesday 26 March');
  });
});

describe('viewerClock', () => {
  it('uses a recognised preference', () => {
    expect(viewerClock('Asia/Tokyo')).toEqual({ timeZone: 'Asia/Tokyo' });
  });

  it('falls back to the runtime zone with no preference', () => {
    expect(viewerClock()).toEqual({});
    expect(viewerClock(null)).toEqual({});
    expect(viewerClock('')).toEqual({});
  });

  it('falls back rather than throwing on an unrecognised preference', () => {
    expect(isValidTimeZone('Mars/Olympus_Mons')).toBe(false);
    expect(viewerClock('Mars/Olympus_Mons')).toEqual({});
  });

  it('follows the process zone when no preference is given', () => {
    withProcessTimeZone('Pacific/Auckland', () => {
      expect(resolvedTimeZone(viewerClock())).toBe('Pacific/Auckland');
      expect(formatTime(START, { ...viewerClock(), locale: 'en-GB' })).toBe(
        '15:00'
      );
    });
  });

  it('re-reads the runtime default on every call', () => {
    withProcessTimeZone('Pacific/Auckland', () => {
      expect(resolvedTimeZone(viewerClock())).toBe('Pacific/Auckland');
    });
    // Re-read on every call, not frozen at first use.
    withProcessTimeZone('America/Los_Angeles', () => {
      expect(resolvedTimeZone(viewerClock())).toBe('America/Los_Angeles');
      expect(formatTime(START, { ...viewerClock(), locale: 'en-GB' })).toBe(
        '19:00'
      );
    });
  });
});

describe('clockFor', () => {
  it('ignores a preference before hydration', () => {
    expect(clockFor('utc', 'Asia/Tokyo')).toBe(UTC_CLOCK);
  });

  it('applies a preference after hydration', () => {
    expect(clockFor('local', 'Asia/Tokyo')).toEqual({
      timeZone: 'Asia/Tokyo'
    });
    expect(clockFor('local')).toEqual({});
  });
});

describe('formatTime', () => {
  it('uses a 24-hour clock by default, whatever the locale', () => {
    expect(formatTime('2024-03-26T15:05:00Z', clockIn('UTC', 'en-US'))).toBe(
      '15:05'
    );
  });

  it('uses a 12-hour clock when asked', () => {
    expect(
      formatTime('2024-03-26T15:05:00Z', clockIn('UTC', 'en-US'), {
        use12Hour: true
      })
    ).toMatch(/^03:05\s?PM$/);
  });
});

describe('day comparison', () => {
  it('keys an instant by its calendar day in the clock’s zone', () => {
    expect(dayKey(START, UTC_CLOCK)).toBe('2024-03-26');
    expect(dayKey(START, clockIn('America/Los_Angeles'))).toBe('2024-03-25');
  });

  it('keys in Gregorian Latin digits whatever the locale', () => {
    expect(dayKey(START, clockIn('UTC', 'th-TH-u-ca-buddhist-nu-thai'))).toBe(
      '2024-03-26'
    );
  });

  it('compares days in the clock’s zone', () => {
    const a = '2024-03-26T10:30:00Z';
    const b = '2024-03-26T11:30:00Z';
    expect(isSameDay(a, b, UTC_CLOCK)).toBe(true);
    expect(isSameDay(a, b, clockIn('Pacific/Auckland'))).toBe(false);
  });
});

describe('zone identification', () => {
  it('recognises UTC and its aliases, but not a zone that is merely +00:00', () => {
    expect(isUtcClock(UTC_CLOCK)).toBe(true);
    expect(isUtcClock(clockIn('Etc/UTC'))).toBe(true);
    expect(isUtcClock(clockIn('Europe/London'))).toBe(false);
    expect(isUtcClock(clockIn('Africa/Abidjan'))).toBe(false);
  });

  it('labels a zone as it stands at the reference instant', () => {
    expect(timeZoneLabel(UTC_CLOCK, START)).toBe('UTC');
    expect(timeZoneLabel(clockIn('Asia/Tokyo'), START)).toBe('GMT+9');
    expect(
      timeZoneLabel(clockIn('Europe/London'), '2024-01-15T12:00:00Z')
    ).toBe('GMT');
    expect(
      timeZoneLabel(clockIn('Europe/London'), '2024-07-15T12:00:00Z')
    ).toBe('BST');
  });
});
