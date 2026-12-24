import type { AgendaEntryKind } from './AgendaCalculations';
import { agendaExtraLabels } from '@/app/agendaExtras';
import { formatTimeRange, type Clock, type DateFormat } from '@/lib/zonedTime';

/** How the agenda writes a day heading, e.g. `Monday 31 August`. */
export const AGENDA_DAY_FORMAT: DateFormat = {
  weekday: 'long',
  day: 'numeric',
  month: 'long'
};

/** Badge text for entries with no session page; `null` for ordinary sessions. */
export const kindLabel = (kind: AgendaEntryKind) =>
  kind === 'session' ? null : agendaExtraLabels[kind];

/**
 * The full entry description, used as the accessible name and the hover title.
 * The visible content is trimmed to fit the block, so this is the only place
 * that is guaranteed to carry everything.
 */
export const describeEntry = (
  entry: {
    title: string;
    speakers: string[];
    startTime: Date;
    endTime: Date;
    kind: AgendaEntryKind;
  },
  clock: Clock
) => {
  const label = kindLabel(entry.kind);
  return [
    entry.title,
    label,
    entry.speakers.length > 0 ? entry.speakers.join(', ') : null,
    formatTimeRange(entry.startTime, entry.endTime, clock)
  ]
    .filter((part): part is string => part !== null && part !== '')
    .join('. ');
};
