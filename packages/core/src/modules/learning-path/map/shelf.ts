import type { SkillTextLang } from "./types.js";

export const SHELF_TRAITS = ["color", "size", "detail", "inside"] as const;
export type ShelfTrait = (typeof SHELF_TRAITS)[number];
export type ShelfThing = Readonly<Record<ShelfTrait, string>>;

/**
 * Things in front of the learner, one of them the other person's, who alone knows which: the learner asks, puts aside
 * those that do not fit and hands over the one left. That last act is the scene's last aim.
 */
export interface Shelf {
  /** No single answer leaves only one of them, or there would be nothing to ask. */
  things: readonly ShelfThing[];
  text: Readonly<Record<SkillTextLang, ShelfText>>;
}

interface ShelfText {
  how: string;
  give: string;
  inside: string;
  names: Readonly<Record<string, string>>;
}

/** The shelf as the learner sees it: `label` says in words what is drawn. */
export interface ShelfView {
  how: string;
  give: string;
  things: (ShelfThing & { label: string })[];
}

export function shelfView({ things, text }: Shelf, lang: SkillTextLang): ShelfView {
  const { how, give, inside, names } = text[lang];
  const name = (word: string) => names[word] ?? word;
  return {
    how,
    give,
    things: things.map((thing) => ({
      ...thing,
      label: `${name(thing.color)}, ${name(thing.size)}, ${name(thing.detail)}. ${inside}: ${name(thing.inside)}`,
    })),
  };
}

export const describeThing = ({ color, size, detail, inside }: ShelfThing): string =>
  `${color}, ${size}, ${detail === "plain" ? "plain, with no picture on it" : `with a white ${detail}`}, inside: ${inside}`;

export const BACKPACKS: Shelf = {
  things: [
    { color: "blue", size: "large", detail: "stripe", inside: "umbrella" },
    { color: "red", size: "small", detail: "stripe", inside: "book" },
    { color: "green", size: "small", detail: "plain", inside: "book" },
    { color: "red", size: "large", detail: "star", inside: "headphones" },
    { color: "blue", size: "small", detail: "star", inside: "book" },
    { color: "green", size: "large", detail: "stripe", inside: "headphones" },
    { color: "red", size: "large", detail: "plain", inside: "umbrella" },
    { color: "blue", size: "small", detail: "plain", inside: "umbrella" },
  ],
  text: {
    en: {
      how: "Ask what theirs is like and tap the ones that do not fit.",
      give: "Hand over this one",
      inside: "Inside",
      names: {
        blue: "Blue",
        red: "Red",
        green: "Green",
        small: "small",
        large: "large",
        stripe: "with a stripe",
        star: "with a star",
        plain: "plain",
        umbrella: "an umbrella",
        book: "a book",
        headphones: "headphones",
      },
    },
    ru: {
      how: "Спрашивайте, какой он, и нажимайте на те, что не подходят.",
      give: "Отдать этот",
      inside: "Внутри",
      names: {
        blue: "Синий",
        red: "Красный",
        green: "Зелёный",
        small: "маленький",
        large: "большой",
        stripe: "с полосой",
        star: "со звездой",
        plain: "без рисунка",
        umbrella: "зонт",
        book: "книга",
        headphones: "наушники",
      },
    },
  },
};
