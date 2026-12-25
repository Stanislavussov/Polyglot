export type MemeLevel = "A2" | "B1" | "B2" | "C1";
export const MEME_LEVELS: readonly MemeLevel[] = ["A2", "B1", "B2", "C1"];

/** What is drawn around the hero. The hero is always the learner's own monster: no meme borrows a photo or a character. */
export const MEME_SCENES = [
  "plain",
  "bed",
  "coins",
  "cup",
  "desk",
  "door",
  "empty",
  "fridge",
  "night",
  "party",
  "phone",
  "pizza",
  "plant",
  "rain",
  "screen",
  "shop",
  "sofa",
  "sponge",
  "tea",
] as const;
export type MemeScene = (typeof MEME_SCENES)[number];

export type MemeFace = "calm" | "think" | "smile" | "happy" | "open" | "yuck" | "sleep";

export interface MemeShot {
  text?: string;
  face: MemeFace;
  scene: MemeScene;
}

export interface MemeTexts {
  /** What the phrase means; goes on the card when it is saved, so it is a translation, not a comment. */
  meaning: string;
  /** What it would mean word for word: the wrong answer worth falling for. */
  trap: string;
  /** Why it is funny, and whom to say it to. */
  why: string;
}

export interface Meme {
  id: string;
  level: MemeLevel;
  /** As it goes to the dictionary. */
  phrase: string;
  inputType: "word" | "phrase";
  /** The same phrase as it stands in the meme, letter for letter. */
  marked: string;
  /** The meme whose meaning is the third answer: the same kind of words, and wrong here beyond doubt. */
  decoy: string;
  /** One picture; two side by side; "not this, but that"; or a chat. */
  layout: "scene" | "pair" | "choice" | "chat";
  title?: string;
  lines?: readonly { who: string; text: string }[];
  shots: readonly MemeShot[];
  /** By language code, English included. */
  texts: Readonly<Record<string, MemeTexts>>;
}

/** The learner's language, or English when the memes are not told in it. */
export function memeTexts(meme: Meme, lang: string): MemeTexts & { lang: string } {
  const code = meme.texts[lang] ? lang : "en";
  return { lang: code, ...(meme.texts[code] as MemeTexts) };
}
