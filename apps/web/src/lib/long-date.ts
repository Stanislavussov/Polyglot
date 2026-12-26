import { lang } from "./i18n";

/** "February 2027": for an estimate, where a day would promise too much. */
export function monthAndYear(value: string): string {
  return new Date(value).toLocaleDateString(lang.value, { month: "long", year: "numeric" });
}

/** "Saturday, 26 December" for a day of the calendar, `YYYY-MM-DD`: read as noon here, or it would be the day before west of Greenwich. */
export function weekdayAndDate(day: string): string {
  return new Date(`${day}T12:00`).toLocaleDateString(lang.value, { weekday: "long", day: "numeric", month: "long" });
}

/** "21 February 2027" in the page's language. */
export function longDate(value: string | Date): string {
  return new Date(value).toLocaleDateString(lang.value, { day: "numeric", month: "long", year: "numeric" });
}
