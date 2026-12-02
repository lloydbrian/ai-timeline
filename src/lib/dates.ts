/** Milestone dates: a year, and a month when the source gives one ("Sep 2012" or "2019"). */

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

export interface MilestoneDate {
  year: number;
  month?: number | undefined;
}

/** Parses the seed's "when" text: "Sep 2012" or "2012". Throws on anything else. */
export function parseWhen(when: string): MilestoneDate {
  const dated = /^([A-Z][a-z]{2}) (\d{4})$/.exec(when);
  if (dated) {
    const index = MONTHS.indexOf(dated[1] as (typeof MONTHS)[number]);
    if (index < 0) throw new Error(`unknown month in "${when}"`);
    return { year: Number(dated[2]), month: index + 1 };
  }
  if (/^\d{4}$/.test(when)) return { year: Number(when) };
  throw new Error(`unrecognised date "${when}": expected "Mon YYYY" or "YYYY"`);
}

/** The display text: "Sep 2012", or "2012" when there is no month. */
export function formatWhen(date: MilestoneDate): string {
  if (date.month === undefined) return String(date.year);
  const name = MONTHS[date.month - 1];
  if (name === undefined) throw new Error(`month ${date.month} is out of range`);
  return `${name} ${date.year}`;
}

/**
 * Oldest first, as the timeline reads: by year, then by month; a date with a
 * year only sorts after the dated milestones of its year (as the reference does).
 */
export function compareDates(a: MilestoneDate, b: MilestoneDate): number {
  if (a.year !== b.year) return a.year - b.year;
  return (a.month ?? 13) - (b.month ?? 13);
}

/**
 * Newest first, for "New lately" (D14): by year, then by month, newest first; a
 * date with a year only sorts after the dated milestones of its year, so it is
 * never treated as the newest of its year (the reference put it first).
 */
export function compareNewest(a: MilestoneDate, b: MilestoneDate): number {
  if (a.year !== b.year) return b.year - a.year;
  return (b.month ?? 0) - (a.month ?? 0);
}

/** Today's date as YYYY-MM-DD in UTC, for "checked dates are not in the future". */
export function todayUtc(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}
