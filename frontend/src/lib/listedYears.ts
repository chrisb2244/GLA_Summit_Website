import { currentDisplayYear } from '@/app/configConstants';
import { summityears, type SummitYear } from '@/lib/databaseModels';

// The 2020 event has no presentations or presenters on this site.
const YEARS_WITHOUT_CONTENT: readonly SummitYear[] = ['2020'];

/** Years with content, up to and including `latest`, latest first. */
export const listedYearsUpTo = (latest: SummitYear): SummitYear[] =>
  summityears
    .filter((year) => year <= latest && !YEARS_WITHOUT_CONTENT.includes(year))
    .sort((a, b) => b.localeCompare(a));

/**
 * Years with public presentation and presenter lists, latest first.
 *
 * Stops at currentDisplayYear: a later year exists in the database before it
 * has any accepted presentations, and should not be linked until it does.
 */
export const listedYears = listedYearsUpTo(currentDisplayYear);
