/**
 * Spec — English in memes:
 *
 * 1. The set: ids of its own, the phrase stands in the meme letter for letter, every site language has all three texts,
 *    and the three answers of a question are three different ones.
 * 2. A round is five memes, each once: at most two whose day has come while there are new ones, the new ones nearest to
 *    the learner's level first.
 * 3. Once all have been seen a round is still full: those that wait longest come first.
 * 4. A native language the memes are not told in gets English.
 */
import { readdirSync } from "node:fs";
import { type Meme, memeTexts } from "@polyglot/core/memes";
import memesJson from "@polyglot/core/memes.json";
import { describe, expect, it } from "vitest";
import { answersFor, aroundPhrase, dealMemes } from "./memes";

const MEMES = memesJson as unknown as readonly Meme[];
const LANGUAGES = readdirSync(new URL("../../../../packages/core/src/modules/i18n/locales/", import.meta.url)).map(
  (file) => file.replace(".json", ""),
);
const ids = (memes: readonly Meme[]) => memes.map(({ id }) => id);
const captions = ({ title, lines = [], shots }: Meme) => [
  title,
  ...lines.map(({ text }) => text),
  ...shots.map(({ text }) => text),
];
/** Not random, but it moves: the same number for all would leave everything in its place. */
const steady = () => {
  let at = 0;
  return () => {
    at = (at * 31 + 7) % 101;
    return at / 101;
  };
};

describe("the memes", () => {
  it("each teach a phrase that stands in them, in every site language", () => {
    expect(new Set(ids(MEMES)).size).toBe(MEMES.length);
    for (const meme of MEMES) {
      expect(
        captions(meme).filter((text) => text?.includes(meme.marked)),
        meme.id,
      ).toHaveLength(1);
      for (const code of LANGUAGES) {
        const texts = memeTexts(meme, code);
        expect([texts.lang, texts.meaning && texts.trap && texts.why && true], `${meme.id} ${code}`).toEqual([
          code,
          true,
        ]);
      }
    }
  });

  it("ask with one right answer and two different wrong ones", () => {
    for (const meme of MEMES)
      for (const code of LANGUAGES) {
        const answers = answersFor(meme, MEMES, code, steady());
        expect(new Set(answers.map(({ text }) => text)).size, `${meme.id} ${code}`).toBe(3);
        expect(answers.filter(({ right }) => right).map(({ text }) => text)).toEqual([memeTexts(meme, code).meaning]);
      }
  });

  it("speak English to whoever speaks a language they are not told in", () => {
    expect(memeTexts(MEMES[0] as Meme, "ja")).toMatchObject({ lang: "en", ...(MEMES[0] as Meme).texts.en });
  });
});

describe("a round of memes", () => {
  it("starts a newcomer at their own level", () => {
    expect(new Set(dealMemes(MEMES, {}, 10, "A1", steady()).map(({ level }) => level))).toEqual(new Set(["A2"]));
    expect(new Set(dealMemes(MEMES, {}, 10, "B1", steady()).map(({ level }) => level))).toEqual(new Set(["B1"]));
    const advanced = dealMemes(MEMES, {}, 10, "C2", steady()).map(({ level }) => level);
    expect(new Set(advanced)).toEqual(new Set(["C1", "B2"]));
  });

  it("mixes two memes whose day has come with new ones, each once", () => {
    const known = Object.fromEntries(["fomo", "ghost", "broke"].map((id) => [id, { good: 1, due: 9 }]));
    const round = ids(dealMemes(MEMES, known, 10, "B1", steady()));
    expect(new Set(round).size).toBe(5);
    expect(round.filter((id) => known[id])).toHaveLength(2);
  });

  it("stays full when everything has been seen, the longest waiting first", () => {
    const known = Object.fromEntries(MEMES.map(({ id }, index) => [id, { good: 1, due: 20 + index }]));
    expect(new Set(ids(dealMemes(MEMES, known, 10, "B1", steady())))).toEqual(new Set(ids(MEMES).slice(0, 5)));
  });
});

describe("a caption", () => {
  it("is cut around its phrase, and left whole without it", () => {
    expect(aroundPhrase("Can I take a rain check?", "take a rain check")).toEqual(["Can I ", "take a rain check", "?"]);
    expect(aroundPhrase("Running at 6 a.m.?", "take a rain check")).toEqual(["Running at 6 a.m.?", "", ""]);
  });
});
