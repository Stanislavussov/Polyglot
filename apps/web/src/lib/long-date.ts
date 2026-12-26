import { lang } from "../vue/i18n";

/** "February 2027": for an estimate, where a day would promise too much. */
export function monthAndYear(value: string): string {
  return new Date(value).toLocaleDateString(lang.value, { month: "long", year: "numeric" });
}

/** "21 February 2027" in the page's language. */
export function longDate(value: string | Date): string {
  return new Date(value).toLocaleDateString(lang.value, { day: "numeric", month: "long", year: "numeric" });
}
