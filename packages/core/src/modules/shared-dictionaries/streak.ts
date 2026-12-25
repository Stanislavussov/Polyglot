const DAY_MS = 86_400_000;
const FORGIVEN_EVERY_DAYS = 7;

const dayNumber = (day: string): number => Date.parse(day) / DAY_MS;

/**
 * Days in a row up to today, as YYYY-MM-DD of the learner's own calendar. Only days with a word count, but one missed
 * day in any seven does not start it over: a streak that dies of one busy evening pushes people instead of inviting them.
 * Today without a word yet is not a miss.
 */
export function daysInRow(days: readonly string[], today: string): number {
  let count = 0;
  let last: number | null = null;
  let missed: number | null = null;

  const goOn = (day: number): boolean => {
    if (last === null || day - last > 2) return false;
    if (day - last < 2) return true;
    if (missed !== null && last + 1 - missed < FORGIVEN_EVERY_DAYS) return false;
    missed = last + 1;
    return true;
  };

  for (const day of [...new Set(days)].sort().map(dayNumber)) {
    if (!goOn(day)) {
      count = 0;
      missed = null;
    }
    count += 1;
    last = day;
  }
  return goOn(dayNumber(today)) ? count : 0;
}

/** So many keep the days for the whole team: in a big one somebody is always away, and nobody should be to blame. */
const ENOUGH_MEMBERS = 4;

/** Days in a row of the team, from its members' own: up to four members everybody counts, in a bigger team the best four. */
export function teamDaysInRow(memberDays: readonly number[]): number {
  const best = [...memberDays].sort((a, b) => b - a).slice(0, ENOUGH_MEMBERS);
  return best.at(-1) ?? 0;
}
