import type { SkillTextLang } from "./types.js";

export const SHELF_TRAITS = ["color", "size", "inside"] as const;
export type ShelfTrait = (typeof SHELF_TRAITS)[number];
export type ShelfThing = Readonly<Record<ShelfTrait, string>>;

/**
 * Things alike on a shelf in front of the learner, one of them theirs: described in the talk, those that do not fit drop
 * out until one is left. The words of `things` are what the model answers with; `text.names` says them to the learner.
 */
export interface Shelf {
  /** Each has a twin that only what is inside tells apart, so no description can stop half-way. */
  things: readonly ShelfThing[];
  /** What an aim has the learner say, by its number: it is done when that is true of their own thing. */
  traitsOfAim: Readonly<Record<number, readonly ShelfTrait[]>>;
  text: Readonly<Record<SkillTextLang, ShelfText>>;
}

interface ShelfText {
  yours: string;
  inside: string;
  gone: string;
  names: Readonly<Record<string, string>>;
}

/** The shelf as the learner sees it. */
export interface ShelfView {
  yours: string;
  gone: string;
  things: { color: string; size: string; label: string; inside: string }[];
}

export function shelfView({ things, text }: Shelf, lang: SkillTextLang): ShelfView {
  const { yours, gone, inside, names } = text[lang];
  const name = (word: string) => names[word] ?? word;
  return {
    yours,
    gone,
    things: things.map((thing) => ({
      color: thing.color,
      size: thing.size,
      label: `${name(thing.color)}, ${name(thing.size)}`,
      inside: `${inside}: ${name(thing.inside)}`,
    })),
  };
}

export type Told = Partial<Record<ShelfTrait, { value: string; said: string }>>;

/** By number, the things that everything told so far is true of. */
export function stillFitting(things: readonly ShelfThing[], told: Told): number[] {
  return things.flatMap((thing, index) =>
    SHELF_TRAITS.every((trait) => !told[trait] || told[trait].value === thing[trait]) ? [index] : [],
  );
}

export const BACKPACKS: Shelf = {
  things: [
    { color: "blue", size: "small", inside: "umbrella" },
    { color: "red", size: "large", inside: "book" },
    { color: "blue", size: "large", inside: "headphones" },
    { color: "blue", size: "small", inside: "book" },
    { color: "red", size: "large", inside: "headphones" },
    { color: "blue", size: "large", inside: "umbrella" },
  ],
  traitsOfAim: { 1: ["color", "size"], 2: ["inside"] },
  text: {
    en: {
      yours: "Your backpack",
      inside: "Inside",
      gone: "does not fit",
      names: {
        blue: "Blue",
        red: "Red",
        small: "small",
        large: "large",
        umbrella: "an umbrella",
        book: "a book",
        headphones: "headphones",
      },
    },
    ru: {
      yours: "Ваш рюкзак",
      inside: "Внутри",
      gone: "не подходит",
      names: {
        blue: "Синий",
        red: "Красный",
        small: "маленький",
        large: "большой",
        umbrella: "зонт",
        book: "книга",
        headphones: "наушники",
      },
    },
  },
};
