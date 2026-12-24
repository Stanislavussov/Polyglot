import type { KidsLevel } from "./kids-lesson";
import { KIDS_VOICE_LANGS, type KidsVoiceLang } from "./kids-lines";
import type { KidsKnowledge } from "./kids-memory";

/** A child's way through the lessons. Kept on this device only: the server just counts lessons, with no account and no words. */
export interface KidsProgress {
  /** Lessons finished; each one gave a sticker. */
  done: number;
  knowledge: KidsKnowledge;
}

/** What the parent picks. From ten on the ordinary modes fit better, so no level belongs to it. */
export const KIDS_AGES = ["4–6", "7–9", "10+"] as const;
export type KidsAge = (typeof KIDS_AGES)[number];
const AGE_KEY = "polyglot.kids.age";

const VOICE_KEY = "polyglot.kids.voice";
const recorded = (code: string | null): KidsVoiceLang | undefined =>
  KIDS_VOICE_LANGS.find((lang) => lang === code?.toLowerCase().split("-")[0]);

/** Each level is a way of its own: a child who starts to read begins again, now with the words written. */
const KEYS: Record<KidsLevel, string> = { little: "polyglot.kids", reader: "polyglot.kids.reader" };
const NOTHING: KidsProgress = { done: 0, knowledge: {} };

export function loadKids(level: KidsLevel = "little"): KidsProgress {
  try {
    const saved = JSON.parse(localStorage.getItem(KEYS[level]) ?? "null") as Partial<KidsProgress> | null;
    // Lessons done without a memory of them would leave a review with nothing to ask.
    return saved?.knowledge ? { ...NOTHING, ...saved } : NOTHING;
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

/** What the parent picked, or else the language of the device, or else of the site. */
export function loadKidsVoiceLang(device: string, site: string): KidsVoiceLang {
  let picked: string | null = null;
  try {
    picked = localStorage.getItem(VOICE_KEY);
  } catch {
    // Blocked storage: the device decides.
  }
  return recorded(picked) ?? recorded(device) ?? recorded(site) ?? "en";
}

export function saveKidsVoiceLang(lang: KidsVoiceLang): void {
  try {
    localStorage.setItem(VOICE_KEY, lang);
  } catch {
    // Picked again on the next visit.
  }
}
