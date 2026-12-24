import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { UTC_CLOCK } from '@/lib/zonedTime';
import { formatTimestamp, TimestampSpan } from './TimestampSpan';

afterEach(cleanup);

// The clock-level rules (fixed UTC text, hand-joined ranges, dates repeated
// across midnight, caller-provided zones) are covered in lib/zonedTime.test.ts.
// These cover what TimestampSpan adds on top: the value shapes it accepts, and
// which clock each render phase uses.

const START = '2024-03-26T02:00:00+00:00';
const END = '2024-03-26T02:45:00+00:00';

const times = (container: HTMLElement) =>
  [...container.querySelectorAll('time')].map((t) => t.textContent);

describe('formatTimestamp', () => {
  it('formats a single time with the zone name', () => {
    expect(formatTimestamp(START, UTC_CLOCK)).toBe('02:00 UTC');
  });

  it('formats a range with the zone name once', () => {
    expect(
      formatTimestamp({ start: START, end: END }, UTC_CLOCK, {
        dateFormat: { day: '2-digit', month: 'long', year: 'numeric' }
      })
    ).toBe('26 March 2024, 02:00 – 02:45 UTC');
  });

  it('renders nothing for a null value', () => {
    expect(formatTimestamp(null, UTC_CLOCK)).toBe('');
  });
});

describe('TimestampSpan', () => {
  it('server-renders the utc zone', () => {
    const html = renderToString(<TimestampSpan utcValue={START} />);
    expect(html).toContain('data-zone="utc"');
    expect(html).toContain('02:00 UTC');
  });

  it('server-renders UTC even when given a preferred zone', () => {
    const html = renderToString(
      <TimestampSpan utcValue={START} timeZone='Pacific/Auckland' />
    );
    expect(html).toContain('02:00 UTC');
  });

  it('renders the local zone on the client after hydration', () => {
    const { container } = render(<TimestampSpan utcValue={START} />);
    const span = container.querySelector('[data-zone]');
    expect(span?.getAttribute('data-zone')).toBe('local');
    expect(container.querySelector('time')?.getAttribute('dateTime')).toBe(
      START
    );
  });

  it('renders in a preferred zone after hydration', () => {
    const { container } = render(
      <TimestampSpan utcValue={START} timeZone='Pacific/Auckland' />
    );
    expect(times(container)[0]).toMatch(/^15:00\b/);
  });

  it('adds a UTC line under a non-UTC time when displayUTC is set', () => {
    const { container } = render(
      <TimestampSpan utcValue={START} timeZone='Pacific/Auckland' displayUTC />
    );
    expect(times(container)).toEqual([
      expect.stringMatching(/^15:00\b/),
      '02:00 UTC'
    ]);
  });

  it('leaves the UTC line out when the time is already in UTC', () => {
    const { container } = render(
      <TimestampSpan utcValue={START} timeZone='UTC' displayUTC />
    );
    expect(times(container)).toHaveLength(1);
  });
});
