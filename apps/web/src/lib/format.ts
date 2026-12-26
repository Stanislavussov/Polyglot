const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

// "in 3 hours" reads better than a clock time, which would need the learner's time zone spelled out.
export function formatReset(resetAt: string | undefined, lang: string, now: number = Date.now()): string {
  if (!resetAt) return "";
  const diff = Date.parse(resetAt) - now;
  const formatter = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });
  if (Number.isNaN(diff) || diff <= MINUTE_MS) return formatter.format(1, "minute");
  if (diff < HOUR_MS) return formatter.format(Math.ceil(diff / MINUTE_MS), "minute");
  return formatter.format(Math.ceil(diff / HOUR_MS), "hour");
}

const DAY_MS = 24 * HOUR_MS;

// A review date is "due now" once it has passed; otherwise it is shown relative to now, in the largest fitting unit.
export function formatDue(dueAt: string, lang: string, now: number = Date.now()): { due: boolean; time: string } {
  const diff = Date.parse(dueAt) - now;
  if (Number.isNaN(diff) || diff <= 0) return { due: true, time: "" };
  const formatter = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });
  if (diff < HOUR_MS) return { due: false, time: formatter.format(Math.max(1, Math.ceil(diff / MINUTE_MS)), "minute") };
  if (diff < DAY_MS) return { due: false, time: formatter.format(Math.ceil(diff / HOUR_MS), "hour") };
  return { due: false, time: formatter.format(Math.ceil(diff / DAY_MS), "day") };
}

// Chrome has no month names for Kazakh and writes "2026 M12 26"; the figures alone, "26.12.2026", are read by everyone.
const NO_MONTH_NAMES = /\bM\d{2}\b/;
const FIGURES: Intl.DateTimeFormatOptions = { day: "2-digit", month: "2-digit", year: "numeric" };

function written(
  date: Date,
  lang: string,
  options: Intl.DateTimeFormatOptions,
  figures: Intl.DateTimeFormatOptions = FIGURES,
): string {
  const text = date.toLocaleDateString(lang, options);
  return NO_MONTH_NAMES.test(text) ? date.toLocaleDateString("de", figures) : text;
}

/** "February 2027": for an estimate, where a day would promise too much. */
export function monthAndYear(value: string, lang: string): string {
  return written(new Date(value), lang, { month: "long", year: "numeric" }, { month: "2-digit", year: "numeric" });
}

/** "Saturday, 26 December" for a day of the calendar, `YYYY-MM-DD`: read as noon here, or it would be the day before west of Greenwich. */
export function weekdayAndDate(day: string, lang: string): string {
  return written(new Date(`${day}T12:00`), lang, { weekday: "long", day: "numeric", month: "long" });
}

/** "21 February 2027" in the page's language. */
export function longDate(value: string | Date, lang: string): string {
  return written(new Date(value), lang, { day: "numeric", month: "long", year: "numeric" });
}
