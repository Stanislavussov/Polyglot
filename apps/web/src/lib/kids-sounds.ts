/** Silly noises behind the praise, in turn, so a right answer never sounds quite the same; the last one ends a lesson. */
export const KIDS_SOUNDS = ["boing", "giggle", "xylophone", "babble", "whistle", "bubbles", "fanfare"] as const;
/** The monster yawns, and a little lullaby: enough for today. */
export const KIDS_GOODNIGHT = "goodnight";
export type KidsSound = (typeof KIDS_SOUNDS)[number] | typeof KIDS_GOODNIGHT;
/** Tunes to play behind the lessons, a different one each time. */
export const KIDS_TUNES = ["bounce", "jungle", "disco", "space"] as const;
export type KidsTune = (typeof KIDS_TUNES)[number];
/** Drawn by `scripts/kids-music.ts` to repeat after exactly this long: 16 bars at 77 to 96 beats a minute, so nothing hurries the child. */
export const KIDS_TUNE_SECONDS: Record<KidsTune, number> = { bounce: 42, jungle: 46, disco: 40, space: 50 };
/**
 * Raise it when a recording or a tune changes under the same name: the service worker plays its saved copy first, so a
 * child who has played before would hear the old one once more.
 */
const KIDS_SOUND_VERSION = 3;
export const kidsSoundUrl = (path: string): string => `/kids/${path}.mp3?v=${KIDS_SOUND_VERSION}`;
