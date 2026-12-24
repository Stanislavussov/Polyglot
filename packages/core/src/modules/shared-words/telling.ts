const MINUTE_MS = 60_000;

/** A person who has the site open sees the word there; the others are told in Telegram after this long. */
export const TELL_AFTER_MS = 2 * MINUTE_MS;
/** Once told and still not opened, the next words from the same friend wait: one message is enough. */
export const TELL_QUIET_MS = 60 * MINUTE_MS;
/** Longer than a night, or a word sent in the evening would be too old by the morning. */
export const TELL_MAX_AGE_MS = 24 * 60 * MINUTE_MS;

const NIGHT_FROM = 22;
const NIGHT_UNTIL = 8;

/** Whether the learner's clock shows an hour at which a friend's word can wait. */
export function isNight(now: Date, timeZone: string | undefined): boolean {
  const hourIn = (zone: string) =>
    Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: zone }).format(now));
  let hour: number;
  try {
    hour = hourIn(timeZone || "UTC");
  } catch {
    // A zone name this runtime does not know.
    hour = hourIn("UTC");
  }
  return hour >= NIGHT_FROM || hour < NIGHT_UNTIL;
}
