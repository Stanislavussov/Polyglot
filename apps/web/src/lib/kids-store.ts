import { KIDS_LESSONS, kidsClips } from "./kids-content";
import { type KidsLevel, type KidsPlace, type KidsStep, lessonClips } from "./kids-lesson";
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
export interface KidsProgress extends KidsPlace {
  /** Lessons finished, reviews too; each one gave a sticker. */
  done: number;
  knowledge: KidsKnowledge;
  unfinished: KidsUnfinished | null;
}

/** What the parent picks. From ten on the ordinary modes fit better, so no level belongs to it. */
export const KIDS_AGES = ["4–6", "7–9", "10+"] as const;
export type KidsAge = (typeof KIDS_AGES)[number];
const AGE_KEY = "polyglot.kids.age";

const VOICE_KEY = "polyglot.kids.voice";
const recorded = (code: string | null | undefined): KidsVoiceLang | undefined =>
  KIDS_VOICE_LANGS.find((lang) => lang === code?.toLowerCase().split("-")[0]);

/** Each level is a way of its own: a child who starts to read begins again, now with the words written. */
const KEYS: Record<KidsLevel, string> = { little: "polyglot.kids", reader: "polyglot.kids.reader" };
const NOTHING: KidsProgress = { done: 0, next: 0, lastDay: null, today: 0, knowledge: {}, unfinished: null };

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

export function loadKids(level: KidsLevel = "little"): KidsProgress {
  try {
    const saved = JSON.parse(localStorage.getItem(KEYS[level]) ?? "null") as Partial<KidsProgress> | null;
    // Lessons done without a memory of them would leave a review with nothing to ask.
    if (!saved?.knowledge) return NOTHING;
    const progress = { ...NOTHING, ...(saved.next === undefined ? fromLessons(saved) : saved) };
    return progress.unfinished && !playable(progress.unfinished) ? { ...progress, unfinished: null } : progress;
  } catch {
    return NOTHING;
  }
}

export function saveKids(progress: KidsProgress, level: KidsLevel = "little"): void {
  try {
    localStorage.setItem(KEYS[level], JSON.stringify(progress));
  } catch {
    // A full or blocked storage only means the next visit starts from the first lesson.
  }
}

export function loadKidsAge(): KidsAge | null {
  try {
    const saved = localStorage.getItem(AGE_KEY);
    return KIDS_AGES.find((age) => age === saved) ?? null;
  } catch {
    return null;
  }
}

export function saveKidsAge(age: KidsAge): void {
  try {
    localStorage.setItem(AGE_KEY, age);
  } catch {
    // Asked again on the next visit.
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
