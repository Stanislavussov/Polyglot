import { KIDS_LESSONS, kidsClips } from "./kids-content";
import { KIDS_LEVELS, type KidsGrowth, type KidsPlace, type KidsStep, lessonClips } from "./kids-lesson";
import { KIDS_VOICE_LANGS, type KidsVoiceLang } from "./kids-lines";
import type { KidsKnowledge } from "./kids-memory";

/** A lesson not finished yet. */
export interface KidsUnfinished {
  day: number;
  /** It brings the next lesson of the course, not only old things. */
  isNew: boolean;
  steps: KidsStep[];
  index: number;
  /** What it showed or asked for so far, and whether without a miss. */
  played: [string, boolean][];
}

/** A child's way through the lessons. Kept on this device only: the server just counts lessons, with no account and no words. */
export interface KidsProgress extends KidsPlace, KidsGrowth {
  /** Lessons finished, reviews too; each one gave a sticker. */
  done: number;
  knowledge: KidsKnowledge;
  unfinished: KidsUnfinished | null;
}

const VOICE_KEY = "polyglot.kids.voice";
const recorded = (code: string | null | undefined): KidsVoiceLang | undefined =>
  KIDS_VOICE_LANGS.find((lang) => lang === code?.toLowerCase().split("-")[0]);

const KEY = "polyglot.kids";
/** Until 2026-12-25 the parent picked an age, and those from 7 to 9 went a way of their own, which spelled from the start. */
const OLD_READER_KEY = "polyglot.kids.reader";
const OLD_AGE_KEY = "polyglot.kids.age";
const NOTHING: KidsProgress = {
  done: 0,
  next: 0,
  lastDay: null,
  today: 0,
  knowledge: {},
  unfinished: null,
  level: "pictures",
  pull: 0,
};

/** Until 2026-12-24 every fifth lesson of the course was a review, and things came back after lessons, not days. */
function fromLessons(saved: Partial<KidsProgress>): Partial<KidsProgress> {
  const done = saved.done ?? 0;
  const known = Object.entries(saved.knowledge ?? {}).map(([id, { good }]) => [id, { good, due: 0 }]);
  return {
    done,
    next: Math.min(done - Math.floor(done / 5), KIDS_LESSONS.length),
    knowledge: Object.fromEntries(known),
  };
}

/** A new version of the site may have dropped a word that a saved lesson asks for: then the lesson is dealt anew. */
function playable({ steps, index }: KidsUnfinished): boolean {
  try {
    const recorded = new Set(kidsClips().map(({ id }) => id));
    return steps[index] !== undefined && lessonClips(steps).every((clip) => recorded.has(clip));
  } catch {
    return false;
  }
}

type Saved = Partial<KidsProgress> | null;
const read = (key: string): Saved => JSON.parse(localStorage.getItem(key) ?? "null") as Saved;

/** The way being gone now. Of the two there used to be, the one last played, or the only one begun. */
function current(): Saved {
  const saved = read(KEY);
  if (KIDS_LEVELS.some((level) => level === saved?.level)) return saved;
  const reader = read(OLD_READER_KEY);
  const reads = reader?.knowledge && (localStorage.getItem(OLD_AGE_KEY) === "7–9" || !saved?.knowledge);
  return reads ? { ...reader, level: "spelling" } : saved && { ...saved, level: "pictures" };
}

export function loadKids(): KidsProgress {
  try {
    const saved = current();
    // Lessons done without a memory of them would leave a review with nothing to ask.
    if (!saved?.knowledge) return NOTHING;
    const { level = "pictures" } = saved;
    const progress = { ...NOTHING, ...(saved.next === undefined ? fromLessons(saved) : saved), level };
    return progress.unfinished && !playable(progress.unfinished) ? { ...progress, unfinished: null } : progress;
  } catch {
    return NOTHING;
  }
}

export function saveKids(progress: KidsProgress): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(progress));
  } catch {
    // A full or blocked storage only means the next visit starts from the first lesson.
  }
}

/**
 * What the parent picked, or else the first recorded of the guesses, the best one first. The device is the weakest: many
 * parents keep their phone in English, and then the child heard nothing but English.
 */
export function loadKidsVoiceLang(...guesses: (string | undefined)[]): KidsVoiceLang {
  let picked: string | null = null;
  try {
    picked = localStorage.getItem(VOICE_KEY);
  } catch {
    // Blocked storage: the guesses decide.
  }
  return [picked, ...guesses].map(recorded).find(Boolean) ?? "en";
}

export function saveKidsVoiceLang(lang: KidsVoiceLang): void {
  try {
    localStorage.setItem(VOICE_KEY, lang);
  } catch {
    // Picked again on the next visit.
  }
}
