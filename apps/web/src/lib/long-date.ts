import { lang } from "./i18n";

// Chrome has no month names for Kazakh and writes "2026 M12 26"; the figures alone, "26.12.2026", are read by everyone.
const NO_MONTH_NAMES = /\bM\d{2}\b/;

function written(date: Date, options: Intl.DateTimeFormatOptions, figures: Intl.DateTimeFormatOptions): string {
  const text = date.toLocaleDateString(lang.value, options);
  return NO_MONTH_NAMES.test(text) ? date.toLocaleDateString("de", figures) : text;
}

/** "February 2027": for an estimate, where a day would promise too much. */
export function monthAndYear(value: string): string {
  return written(new Date(value), { month: "long", year: "numeric" }, { month: "2-digit", year: "numeric" });
}

/** "Saturday, 26 December" for a day of the calendar, `YYYY-MM-DD`: read as noon here, or it would be the day before west of Greenwich. */
export function weekdayAndDate(day: string): string {
  const figures = { day: "2-digit", month: "2-digit", year: "numeric" } as const;
  return written(new Date(`${day}T12:00`), { weekday: "long", day: "numeric", month: "long" }, figures);
}

/** "21 February 2027" in the page's language. */
export function longDate(value: string | Date): string {
  const figures = { day: "2-digit", month: "2-digit", year: "numeric" } as const;
  return written(new Date(value), { day: "numeric", month: "long", year: "numeric" }, figures);
}
