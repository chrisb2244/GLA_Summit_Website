import { describe, expect, it } from 'vitest';
import {
  eventEnd,
  formatEventDates,
  formatEventStartDay,
  formatEventStartTime
} from './eventDates';

// formatRange separates the dates with thin spaces.
const plainSpaces = (text: string) => text.replace(/\s/g, ' ');

describe('eventDates', () => {
  it('ends 24 hours after the start', () => {
    expect(eventEnd('2026').toISOString()).toBe('2026-09-01T12:00:00.000Z');
  });

  it('names a shared month once', () => {
    expect(plainSpaces(formatEventDates('2027'))).toBe('14 – 15 June 2027');
    expect(plainSpaces(formatEventDates('2027', 'short'))).toBe(
      '14 – 15 Jun 2027'
    );
  });

  it('names both months when the event crosses into the next', () => {
    expect(plainSpaces(formatEventDates('2026'))).toBe(
      '31 August – 1 September 2026'
    );
  });

  it('formats the start', () => {
    expect(formatEventStartDay('2027')).toBe('14 June 2027');
    expect(formatEventStartTime('2027')).toBe('12:00 UTC');
  });
});
