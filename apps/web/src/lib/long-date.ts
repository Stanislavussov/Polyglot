import { lang } from "./i18n";

/** "21 February 2027" in the page's language. */
export function longDate(value: string | Date): string {
  return new Date(value).toLocaleDateString(lang.value, { day: "numeric", month: "long", year: "numeric" });
}
