/**
 * Spec — dealing a game of "Feed the monster":
 *
 * 1. With an empty dictionary any level and any studied language gives a full game of ready-made words.
 * 2. Exactly one option of an order is right: no trap is the answer again, nor another word for the same clue.
 * 3. A game is in one language, the main one unless the learner picked another; no sweet is in a different language.
 *    Asked for all of them, it takes every studied language, one word once, with the same word in another as a trap.
 * 4. Own words come before ready-made ones; words missed earlier come first of all; words already played come last,
 *    after ready-made ones not played yet: a small dictionary does not repeat itself game after game.
 *    Opened to learn the new words, it deals the ones never recalled before even those, whatever has been played.
 * 5. The order is always in the learner's own language, and no wrong sweet reads like the order; a word with no native
 *    meaning at hand is not asked. Notes in brackets stay off the sweets.
 *    Nor is a wrong sweet a synonym the card names, or the answer with a word, an article or an accent more or less.
 *    Words not due yet are drawn from the whole dictionary, others on another day.
 * 6. Only a word up for review is marked due.
 * 7. A word says whether "Word snake" could deal it: only such a one can be offered there after a miss.
 * 8. By ear the word itself is asked and the sweets are meanings in the learner's own language: the right one and those
 *    of two other words of the same language, in a mixed game too. Never two right ones: no trap means the word, a
 *    synonym of it or anything that sounds the same. A word whose meaning does not fit a sweet is not asked.
 */
import { describe, expect, it } from "vitest";
import type { SrsDueVocabularyCard } from "../../ports/vocabulary.repository.js";
import { getSupportedLangs } from "../i18n/i18n.js";
import { ALL_LANGUAGES } from "../word-snake/session.js";
import { type FeedWord, fitsFeed, lookAlike, sameMeaning, withOptions } from "./options.js";
import { FEED_ITEMS_PER_GAME, startWordFeed, type WordFeedDeps } from "./service.js";
import type { FeedSession } from "./session.js";
import { soundKey } from "./sounds.js";

const NOW = new Date("2026-12-23T10:00:00Z");
const LANG_ID: Record<string, number> = { ru: 1, de: 2, cs: 3 };

function learner(
  learningLangs: string[],
  {
    level = "A1",
    due = [],
    ahead = [],
    unlearnt = [],
  }: Partial<Record<"due" | "ahead" | "unlearnt", SrsDueVocabularyCard[]>> & { level?: string } = {},
): WordFeedDeps {
  return {
    vocabularyRepository: {
      findDueForSrs: async () => due,
      findAheadForSrs: async () => ahead,
      findUnlearnt: async () => unlearnt,
    },
    userRepository: {
      getSettings: async () => ({ nativeLang: learningLangs.includes("ru") ? "en" : "ru", learningLangs }),
      getLanguageLevels: async () => learningLangs.map((languageCode) => ({ languageCode, proficiencyLevel: level })),
    },
    wordReviewRepository: { findPlayedWords: async () => [] },
    languageCache: { getAllLangs: () => Object.entries(LANG_ID).map(([code, id]) => ({ id, code })) },
  } as unknown as WordFeedDeps;
}

const card = (entryId: number, original: string, text: string, target = "ru") =>
  ({
    translationId: entryId * 10 + (LANG_ID[target] ?? 0),
    entryId,
    original,
    text,
    sourceLangId: LANG_ID.de,
    targetLangId: LANG_ID[target],
    inputType: "word",
  }) as SrsDueVocabularyCard;

function expectFair(game: FeedSession | null): void {
  for (const { options, right, answer, clue, lang } of game?.items ?? []) {
    expect(options).toHaveLength(3);
    expect(options[right]).toEqual({ text: answer, meaning: clue, lang });
    expect(new Set(options.map((o) => o.text.toLowerCase())).size).toBe(3);
    for (const [i, option] of options.entries())
      if (i !== right)
        expect(option.lang === lang && sameMeaning(option.meaning, clue), `${answer} / ${option.text}`).toBe(false);
  }
}

const ALL = { language: ALL_LANGUAGES };

describe("startWordFeed", () => {
  it("plays one language, the main one unless another studied one is picked, and mixes nothing in", async () => {
    const due = [card(1, "Baum", "дерево"), card(1, "Baum", "strom", "cs"), card(2, "Tisch", "стол")];
    const played = async (language?: string) => {
      const game = await startWordFeed(learner(["de", "cs"], { due }), 7, NOW, { language });
      expect(game?.items).toHaveLength(FEED_ITEMS_PER_GAME);
      return new Set(game?.items.flatMap((item) => [item.lang, ...item.options.map((option) => option.lang)]));
    };
    expect(await played()).toEqual(new Set(["de"]));
    expect(await played("cs")).toEqual(new Set(["cs"]));
    expect(await played("fr")).toEqual(new Set(["de"]));
    expect(await played("all")).toEqual(new Set(["de", "cs"]));
  });

  it.each(["A1", "A2", "B1", "B2", "C1", "C2"])("deals a full, fair game at %s in every language", async (level) => {
    for (const lang of getSupportedLangs()) {
      const game = await startWordFeed(learner([lang], { level }), 7, NOW);
      expect(game?.items, lang).toHaveLength(FEED_ITEMS_PER_GAME);
      expect(game?.items.every((item) => item.starterId && !item.due)).toBe(true);
      expectFair(game);
    }
  });

  it("asks in every studied language, each word once, with the same word in another language as a trap", async () => {
    const game = await startWordFeed(learner(["de", "cs", "pl"]), 7, NOW, ALL);
    expectFair(game);
    expect(new Set(game?.items.map((item) => item.lang))).toEqual(new Set(["de", "cs", "pl"]));
    expect(new Set(game?.items.map((item) => item.starterId)).size).toBe(FEED_ITEMS_PER_GAME);
    const twins = game?.items.filter((item) =>
      item.options.some((o) => o.lang !== item.lang && o.meaning === item.clue),
    );
    expect(twins?.length).toBeGreaterThan(FEED_ITEMS_PER_GAME / 2);
  });

  it("puts own words before ready-made ones and marks only the due ones", async () => {
    const deps = learner(["de"], { due: [card(1, "Baum", "дерево")], ahead: [card(2, "Tisch", "стол")] });
    const game = await startWordFeed(deps, 7, NOW);
    expect(game?.items.slice(0, 3).map((item) => [item.entryId, item.due])).toEqual([
      [1, true],
      [2, false],
      [null, false],
    ]);
  });

  it("takes the trap for an own word from its saved translation into another studied language", async () => {
    const deps = learner(["de", "cs"], { due: [card(1, "Baum", "дерево"), card(1, "Baum", "strom", "cs")] });
    const own = (await startWordFeed(deps, 7, NOW, ALL))?.items.filter((item) => item.entryId === 1);
    expect(own).toHaveLength(1);
    expect(own?.[0]?.options.map((o) => o.text)).toEqual(expect.arrayContaining(["Baum", "strom"]));
  });

  // 2026-12-23: a word saved from English was asked for as "Fractional", with a wrong sweet "Fractional" beside it.
  it("asks in the native language for a word saved from one studied language into another", async () => {
    const own = async (due: SrsDueVocabularyCard[]) =>
      (await startWordFeed(learner(["cs", "de"], { due }), 7, NOW, ALL))?.items.filter((item) => item.entryId === 1) ??
      [];
    const toCzech = card(1, "Bruchzahl", "zlomek (podst. jméno)", "cs");

    const [translated] = await own([toCzech, card(1, "Bruchzahl", "дробь")]);
    expect(translated).toMatchObject({ clue: "дробь", clueLang: "ru", answer: "zlomek" });
    expect(translated?.options.find((o) => o.lang === "de")).toMatchObject({ text: "Bruchzahl", meaning: "дробь" });

    const [explained] = await own([{ ...toCzech, nativeMeaning: "дробное число" }]);
    expect(explained).toMatchObject({ clue: "дробное число", clueLang: "ru" });

    expect(await own([toCzech])).toEqual([]);
  });

  it("lays no trap that is a synonym on the card or almost the answer itself", async () => {
    const synonyms = [{ text: "der Stuhl" }];
    const due = [
      { ...card(1, "Sessel", "кресло"), sourceUsage: { explanation: "", synonyms } } as SrsDueVocabularyCard,
      card(2, "der Stuhl", "стул"),
      card(3, "sich setzen", "садиться"),
      card(4, "setzen", "сажать"),
      card(5, "der Sessel", "мягкое место"),
    ];
    const game = await startWordFeed(learner(["de"], { due }), 7, NOW);
    const traps = (id: number) => {
      const item = game?.items.find((found) => found.entryId === id);
      return item?.options.filter((_, i) => i !== item.right).map((option) => option.text) ?? [];
    };
    expect(traps(1)).toHaveLength(2);
    expect(traps(1)).not.toContain("der Stuhl");
    expect(traps(1)).not.toContain("der Sessel");
    expect(traps(3)).not.toContain("setzen");
    expect(traps(4)).not.toContain("sich setzen");
  });

  it.each([
    "A1",
    "B1",
    "C2",
  ])("lays no look-alike trap in a ready-made game of three languages at %s", async (level) => {
    for (const learning of [
      ["en", "cs", "de"],
      ["uk", "pl", "kk"],
      ["es", "it", "pt"],
      ["fr", "en", "es"],
    ])
      for (const { clue, answer, options, right } of (await startWordFeed(learner(learning, { level }), 7, NOW, ALL))
        ?.items ?? [])
        for (const [i, { text }] of options.entries())
          if (i !== right)
            expect([lookAlike(text, answer), lookAlike(text, clue)], `${clue}: ${text}`).toEqual([false, false]);
  });

  it("lays no trap that reads like the order", async () => {
    const due = [card(1, "Fernsprecher", "Telefon"), card(1, "Fernsprecher", "telefon", "cs")];
    for (const learning of [["cs"], ["cs", "de"], ["de", "cs"]])
      for (const { clue, options, right } of (await startWordFeed(learner(learning, { due }), 7, NOW, ALL))?.items ??
        [])
        for (const [i, option] of options.entries())
          if (i !== right) expect(option.text.toLowerCase()).not.toBe(clue.toLowerCase());
  });

  it("never lays a synonym of the answer as a trap", async () => {
    const due = [card(1, "groß", "большой"), card(2, "riesig", "огромный, большой"), card(3, "klein", "маленький")];
    const game = await startWordFeed(learner(["de"], { due }), 7, NOW);
    expect(game?.items[0]?.options.map((o) => o.text)).not.toContain("riesig");
  });

  it("draws the words not due yet from a large dictionary, others every day", async () => {
    const saved = Array.from({ length: 250 }, (_, i) => {
      const letters = String.fromCharCode(97 + Math.floor(i / 26), 97 + (i % 26));
      return card(i + 1, `wort${letters}`, `слово${i}`);
    });
    const deps = learner(["de"]);
    deps.vocabularyRepository.findAheadForSrs = async (_user, _now, limit) => saved.slice(0, limit);
    const met = new Set<number | null>();
    for (let day = 0; day < 10; day++) {
      const game = await startWordFeed(deps, 7, new Date(NOW.getTime() + day * 86_400_000));
      for (const item of game?.items ?? []) met.add(item.entryId);
    }
    expect(met.size).toBeGreaterThan(80);
    expect(Math.max(...[...met].map(Number))).toBeGreaterThan(200);
  });

  it("brings missed words first and played ones last", async () => {
    const due = [card(1, "Baum", "дерево"), card(2, "Tisch", "стол"), card(3, "Haus", "дом")];
    const deps = learner(["de"], { due });
    const game = await startWordFeed(deps, 7, NOW, { seen: [1, 3], again: [3] });
    expect(game?.items.slice(0, 2).map((item) => item.entryId)).toEqual([3, 2]);
    expect(game?.items.slice(2).every((item) => item.starterId)).toBe(true);
    expect(game?.items.some((item) => ["Baum", "der Baum"].includes(item.answer))).toBe(false);

    const first = await startWordFeed(learner(["de"]), 7, NOW);
    const played = first?.items.flatMap((item) => item.starterId ?? []) ?? [];
    const next = await startWordFeed(learner(["de"]), 7, NOW, {
      seenStarters: played,
      againStarters: played.slice(4, 5),
    });
    expect(next?.items[0]?.starterId).toBe(played[4]);
    expect(next?.items.slice(1).some((item) => played.includes(item.starterId ?? ""))).toBe(false);
  });

  it("opens with the words never recalled yet when it is there to learn them", async () => {
    const deps = learner(["de"], {
      due: [card(1, "Baum", "дерево"), card(2, "Tisch", "стол")],
      ahead: [card(3, "Haus", "дом")],
      unlearnt: [card(4, "Fenster", "окно"), card(2, "Tisch", "стол")],
    });
    const dealt = async (unlearnt: boolean) =>
      (await startWordFeed(deps, 7, NOW, { seen: [4], again: [3], unlearnt }))?.items
        .slice(0, 4)
        .map(({ entryId, due }) => [entryId, due]);
    expect(await dealt(true)).toEqual([
      [2, true],
      [4, false],
      [3, false],
      [1, true],
    ]);
    expect((await dealt(false))?.map(([entryId]) => entryId)).toEqual([3, 1, 2, null]);
  });

  it("deals a missed ready-made word before a dictionary full of the learner's own", async () => {
    const words = "Baum Tisch Haus Hund Katze Brot Milch Stuhl Lampe Auto Buch Blume Stadt Fisch Vogel Regen Sonne";
    const ahead = words.split(" ").map((word, i) => card(i + 1, word, `слово ${i}`));
    const game = await startWordFeed(learner(["de"], { ahead }), 7, NOW, { againStarters: ["bottle"] });
    expect(game?.items[0]).toMatchObject({ entryId: null, starterId: "bottle" });
  });

  it("knows which of its words the snake could deal", async () => {
    // Too long for a beginner's board, a note the snake cannot spell, a clue that is a whole explanation.
    const explained = "то, на чём сидят за столом и о чём спорят в магазинах";
    const due = [
      card(1, "Baum", "дерево"),
      card(2, "Schmetterling", "бабочка"),
      card(3, "Tisch (der)", "стол"),
      { ...card(4, "Stuhl", explained), nativeMeaning: "стул" },
      card(5, "Kochtopf", "кастрюля"),
    ];
    const game = await startWordFeed(learner(["de"], { due }), 7, NOW);
    const elsewhere = Object.fromEntries(
      game?.items.map((item) => [item.entryId ?? item.starterId, item.elsewhere]) ?? [],
    );
    expect(elsewhere).toMatchObject({ 1: true, 3: false, 4: false, 5: false });

    const seenStarters: string[] = [];
    const refused = new Set<string>();
    for (let round = 0; round < 20; round++) {
      const { items = [] } = (await startWordFeed(learner(["de"]), 7, NOW, { seenStarters })) ?? {};
      for (const { starterId = "", elsewhere: fits } of items) {
        seenStarters.push(starterId);
        if (!fits) refused.add(starterId);
      }
    }
    // Sentences of the ready-made set, which the snake leaves out however short they are.
    expect(refused).toContain("good night");
  });

  it("gives new words game after game to a learner with a small dictionary", async () => {
    const deps = learner(["de"], { ahead: [card(1, "Baum", "дерево"), card(2, "Tisch", "стол")] });
    const seen: number[] = [];
    const seenStarters: string[] = [];
    for (let round = 0; round < 5; round++) {
      const game = await startWordFeed(deps, 7, NOW, { seen, seenStarters });
      for (const { entryId, starterId } of game?.items ?? []) {
        if (entryId !== null) seen.push(entryId);
        if (starterId) seenStarters.push(starterId);
      }
    }
    expect(seen.sort()).toEqual([1, 2]);
    expect(new Set(seenStarters).size).toBe(5 * FEED_ITEMS_PER_GAME - 2);
  });

  it("has no game for a learner with no language to play in", async () => {
    expect(await startWordFeed(learner([]), 7, NOW)).toBeNull();
  });
});

describe("a game by ear", () => {
  const EAR = { byEar: true };
  const trapsOf = (game: FeedSession | null, entryId: number) => {
    const item = game?.items.find((found) => found.entryId === entryId);
    return item?.options.filter((_, i) => i !== item.right).map((option) => option.text);
  };

  it.each(["A1", "B1", "C2"])("deals a full, fair game at %s in every language", async (level) => {
    for (const lang of getSupportedLangs()) {
      const native = lang === "ru" ? "en" : "ru";
      const game = await startWordFeed(learner([lang], { level }), 7, NOW, EAR);
      expect(game?.items, lang).toHaveLength(FEED_ITEMS_PER_GAME);
      for (const { options, right, answer, clue, byEar } of game?.items ?? []) {
        expect(byEar).toBe(true);
        expect(options).toHaveLength(3);
        expect(options.every((option) => option.lang === native && fitsFeed(option.text))).toBe(true);
        expect(options[right]?.meaning).toBe(answer);
        for (const [i, { text, meaning }] of options.entries()) {
          expect(sameMeaning(text, clue), `${answer}: ${text}`).toBe(i === right);
          if (i !== right) expect(soundKey(meaning, lang), `${answer} / ${meaning}`).not.toBe(soundKey(answer, lang));
        }
      }
    }
  });

  it("asks for own words first, with one short meaning on the sweet and the whole one kept", async () => {
    const due = [card(1, "groß", "большой, крупный (о размере)"), card(2, "Baum", "дерево")];
    const game = await startWordFeed(learner(["de"], { due }), 7, NOW, EAR);
    expect(game?.items.slice(0, 2).map((item) => [item.entryId, item.due])).toEqual([
      [1, true],
      [2, true],
    ]);
    const [first] = game?.items ?? [];
    expect(first).toMatchObject({ answer: "groß", clue: "большой, крупный (о размере)" });
    expect(first?.options[first.right]).toEqual({ text: "большой", meaning: "groß", lang: "ru" });
  });

  it("lays only meanings of the language that is heard in a mixed game", async () => {
    const due = [card(1, "Baum", "дерево"), card(1, "Baum", "strom", "cs"), card(2, "Tisch", "стол")];
    const game = await startWordFeed(learner(["de", "cs"], { due }), 7, NOW, { ...ALL, ...EAR });
    expect(new Set(game?.items.map((item) => item.lang))).toEqual(new Set(["de", "cs"]));
    const german = await startWordFeed(learner(["de"], { due }), 7, NOW, EAR);
    const words = new Set(german?.items.flatMap((item) => item.options.map((option) => option.meaning)));
    for (const { lang, options } of game?.items ?? [])
      if (lang === "cs") expect(options.some((option) => words.has(option.meaning))).toBe(false);
  });

  it("lays no meaning that is right as well: of a homophone, of another sense, or of a synonym", async () => {
    const synonyms = [{ text: "das Schloss" }];
    const due = [
      card(1, "das Meer", "море"),
      card(2, "mehr", "больше"),
      card(3, "Bank", "банк"),
      card(4, "die Bank", "скамья"),
      card(5, "die Sitzbank", "лавка, скамья"),
      { ...card(6, "die Burg", "крепость"), sourceUsage: { explanation: "", synonyms } } as SrsDueVocabularyCard,
      card(7, "das Schloss", "замок"),
    ];
    for (let day = 0; day < 8; day++) {
      const now = new Date(NOW.getTime() + day * 86_400_000);
      const game = await startWordFeed(learner(["de"], { due }), 7, now, EAR);
      expect(trapsOf(game, 1)).not.toContain("больше");
      expect(trapsOf(game, 2)).not.toContain("море");
      expect(trapsOf(game, 3)).not.toContain("лавка");
      expect(trapsOf(game, 6)).not.toContain("замок");
      expect(trapsOf(game, 7)).not.toContain("крепость");
    }
  });

  it("does not ask for a word whose meaning does not fit a sweet or is not in the native language", async () => {
    const due = [
      card(1, "umsichtig", "предусмотрительный"),
      card(2, "Bruchzahl", "zlomek", "cs"),
      card(3, "Baum", "дерево"),
    ];
    const game = await startWordFeed(learner(["de", "cs"], { due }), 7, NOW, EAR);
    const asked = game?.items.map((item) => item.entryId);
    expect(asked).toContain(3);
    expect(asked).not.toContain(1);
    expect(asked).not.toContain(2);
  });
});

describe("orders and phrases", () => {
  it("asks without stress marks and never with a text too long to read whole", async () => {
    const long = "очень длинное объяснение, которое не поместится над игрой целиком";
    const due = [card(1, "frontend", "фронте\u0301нд"), card(2, "Baum", long)];
    const game = await startWordFeed(learner(["de"], { due }), 7, NOW);
    expect(game?.items.find((item) => item.entryId === 1)?.clue).toBe("фронтенд");
    expect(game?.items.some((item) => item.entryId === 2)).toBe(false);
  });

  it("lays phrases beside a phrase and words beside a word while there are enough of them", () => {
    const word = (answer: string, i: number): FeedWord => ({
      entryId: i,
      answer,
      clue: `смысл ${i}`,
      lang: "en",
      due: true,
    });
    const others = ["table", "good morning", "window", "to throw", "red wine"].map((text, i) => word(text, i + 1));
    const texts = (answer: string) =>
      withOptions(word(answer, 0), [], others, () => 0.5)
        ?.options.map((option) => option.text)
        .sort();
    expect(texts("frontend circles")).toEqual(["frontend circles", "good morning", "red wine"]);
    expect(texts("molded")).not.toContain("good morning");
    expect(texts("molded")).not.toContain("red wine");
  });
});
