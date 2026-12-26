import { lang } from "./i18n";

/** Chrome ships no month names for Kazakh and writes "2027 M02 21"; digits in the order people use there are readable. */
const NAMELESS_MONTH = /\bM\d{2}\b/;

function withMonthName(value: string | Date, options: Intl.DateTimeFormatOptions): string {
  const date = new Date(value);
  const named = date.toLocaleDateString(lang.value, { ...options, month: "long", year: "numeric" });
  if (!NAMELESS_MONTH.test(named)) return named;
  const day = options.day && "2-digit";
  return date.toLocaleDateString("ru", { ...options, day, month: "2-digit", year: "numeric" });
}

/** "February 2027": for an estimate, where a day would promise too much. */
export function monthAndYear(value: string): string {
  return withMonthName(value, {});
}

/** "21 February 2027" in the page's language. */
export function longDate(value: string | Date): string {
  return withMonthName(value, { day: "numeric" });
}
