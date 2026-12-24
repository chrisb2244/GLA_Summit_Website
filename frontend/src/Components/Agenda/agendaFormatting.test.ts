import { describe, expect, it } from 'vitest';
import { UTC_CLOCK, formatDate } from '@/lib/zonedTime';
import {
  AGENDA_DAY_FORMAT,
  describeEntry,
  kindLabel
} from './agendaFormatting';

const entry = {
  title: 'LabVIEW is a game',
  speakers: ['Ada Lovelace', 'Alan Turing'],
  startTime: new Date('2024-03-26T02:00:00Z'),
  endTime: new Date('2024-03-26T02:45:00Z'),
  kind: 'session' as const
};

describe('describeEntry', () => {
  it('joins title, speakers and time range', () => {
    expect(describeEntry(entry, UTC_CLOCK)).toBe(
      'LabVIEW is a game. Ada Lovelace, Alan Turing. 02:00 – 02:45'
    );
  });

  it('describes the time on the clock it is given', () => {
    expect(
      describeEntry(entry, { timeZone: 'Pacific/Auckland', locale: 'en-GB' })
    ).toBe('LabVIEW is a game. Ada Lovelace, Alan Turing. 15:00 – 15:45');
  });

  it('leaves out an empty speaker list and names a non-session kind', () => {
    const stage = { ...entry, speakers: [], kind: 'stage' as const };
    const label = kindLabel('stage');
    expect(label).not.toBeNull();
    expect(describeEntry(stage, UTC_CLOCK)).toBe(
      `LabVIEW is a game. ${label}. 02:00 – 02:45`
    );
  });
});

describe('AGENDA_DAY_FORMAT', () => {
  it('writes a day heading as weekday, day and month', () => {
    expect(formatDate(entry.startTime, UTC_CLOCK, AGENDA_DAY_FORMAT)).toBe(
      'Tuesday 26 March'
    );
  });
});
