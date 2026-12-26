import type { SceneGame } from "./game.js";
import type { SkillTextLang } from "./types.js";

type ShelfThing = Readonly<Record<"color" | "size" | "detail" | "inside", string>>;

/** Things in front of the learner, one of them the character's own, to be told from the others by asking. */
interface Shelf {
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

const describe = ({ color, size, detail, inside }: ShelfThing): string =>
  `${color}, ${size}, ${detail === "plain" ? "plain, with no picture on it" : `with a white ${detail}`}, inside: ${inside}`;

const BACKPACKS: Shelf = {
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

const { things, text } = BACKPACKS;
const saidOf = (index: number) => {
  const thing = things[index];
  return thing ? describe(thing) : "";
};

export const LOST_BACKPACK: SceneGame = {
  secrets: things.length,
  answers: things.length,
  isRight: (secret, answer) => secret === answer,
  brief: (secret) =>
    `Your backpack, for you alone to know: ${saidOf(secret)}. The learner sees ${things.length} backpacks and has to find yours by asking. Answer truly and tell only what was asked; asked in general what it is like, tell one of these. Asked for anything not named here, say you do not remember. You get it only when the learner hands it over, never by words.`,
  outcome: (secret, answer) => {
    const now = `The learner has just handed you a backpack: ${saidOf(answer)}.`;
    return secret === answer
      ? `${now} It is yours: say so, thank them and say goodbye.`
      : `${now} It is not yours: say so, and say one thing that is different about yours.`;
  },
  view: (lang) => {
    const { how, give, inside, names } = text[lang];
    const name = (word: string) => names[word] ?? word;
    return {
      kind: "shelf",
      how,
      give,
      secrets: things.length,
      answers: things.map(
        (thing) => `${name(thing.color)}, ${name(thing.size)}, ${name(thing.detail)}. ${inside}: ${name(thing.inside)}`,
      ),
      things: things.map((thing) => ({ ...thing })),
    };
  },
};
