/** The languages "Crack the code" has a book in; each is also a language it translates into. */
export const LOCK_LANGS = ["en", "ru", "uk", "es", "fr", "de", "it", "pt", "pl", "cs", "kk"] as const;
export type LockLang = (typeof LOCK_LANGS)[number];
export const isLockLang = (code: string): code is LockLang => (LOCK_LANGS as readonly string[]).includes(code);

/** A small riddle told in sentences: three dials of four words, and one combination that fits everything said. */
export const STORIES = [
  "home",
  "station",
  "doctor",
  "work",
  "hotel",
  "parcel",
  "flat",
  "interview",
  "repair",
  "film",
  "hike",
  "cat",
] as const;
export type Story = (typeof STORIES)[number];

export const STORY_DIALS = [0, 1, 2] as const;
export type StoryDialIndex = (typeof STORY_DIALS)[number];
export const STORY_OPTIONS = 4;

export interface StoryDial {
  /** The question the dial answers. */
  name: string;
  /** In the form the sentence `not` needs: "in the kitchen", "mit dem Zug". */
  words: readonly string[];
  /** The same words as the learner's dictionary holds them ("kitchen", "der Zug"), after the pattern of the starter words. */
  dictionary: readonly string[];
  /** "It is not {x}." */
  not: string;
}

export interface StoryText {
  intro: string;
  /** How the story ends, said when its lock opens; true whatever the answer was. */
  ending: string;
  dials: readonly StoryDial[];
  /** One sentence for every rule in the game's `RULES`, in the same order. */
  clues: readonly string[];
}

export type LockBook = Readonly<Record<Story, StoryText>>;

export const CLUES_PER_STORY = 24;
/**
 * After a story's own sentences come twelve more, one for each word on its dials: "it was not the cake". They are easy at
 * every level, and with them a half-told sentence ("you can eat it") is enough for a riddle.
 */
export const DENIALS = STORY_DIALS.length * STORY_OPTIONS;
export function denied(id: number): { dial: StoryDialIndex; option: number } | null {
  const word = id - CLUES_PER_STORY;
  return word < 0 ? null : { dial: Math.floor(word / STORY_OPTIONS) as StoryDialIndex, option: word % STORY_OPTIONS };
}

/** Sentence `id` of a story, a denial included; empty when there is no such sentence. */
export function storySentence(text: StoryText, id: number): string {
  const not = denied(id);
  if (!not) return text.clues[id] ?? "";
  const dial = text.dials[not.dial];
  return dial?.not.replace("{x}", dial.words[not.option] ?? "") ?? "";
}

// The ids by which the browser names a text to the server. They carry the language, since one game may mix several.
export const lockWordId = (lang: LockLang, story: Story, dial: number, option: number): string =>
  `${lang}-${story}-${dial}-${option}`;
export const lockSentenceId = (lang: LockLang, story: Story, id: number): string => `${lang}-${story}-${id}`;
