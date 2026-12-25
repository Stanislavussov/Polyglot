/** A moment as a player shows it: 0 → "0:00", 754 → "12:34", 3723 → "1:02:03". */
export function clockTime(seconds: number): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds % 60)}` : `${minutes}:${pad(seconds % 60)}`;
}

/** Null when the length is unknown (0 or missing: a pasted link has none). */
export function videoLength(seconds: number | null): string | null {
  return seconds ? clockTime(seconds) : null;
}

/** 1234567 → "1.2M", in the learner's language. */
export function shortCount(count: number, lang: string): string {
  return new Intl.NumberFormat(lang, { notation: "compact", maximumFractionDigits: 1 }).format(count);
}
