import { describe, expect, it } from "vitest";
import type { SrsDueVocabularyCard } from "../../ports/vocabulary.repository.js";
import type { StarterWord } from "../starter-words/starter-words.js";
import { pickSnakeItems, type SnakeCandidates } from "./pick.js";

const LANGS: Record<number, string> = { 1: "en", 2: "ru", 3: "de" };
let nextId = 1;

function card(original: string, text: string, opts: Partial<SrsDueVocabularyCard> = {}): SrsDueVocabularyCard {
  const id = nextId++;
  return {
    translationId: id,
    entryId: id,
    original,
    sourceLangId: 1,
    targetLangId: 2,
    inputType: original.includes(" ") ? "phrase" : "word",
    emoji: null,
    nativeMeaning: null,
    sourceUsage: null,
    text,
    expressionType: null,
    equivalentNote: null,
    usageNote: null,
    connotationWarning: null,
    details: null,
    difficulty: null,
    srsEaseFactor: 2.5,
    srsInterval: 1,
    srsDueDate: null,
    srsReviewCount: 0,
    ...opts,
  };
}

function source(over: Partial<SnakeCandidates>): SnakeCandidates {
  return {
    due: [],
    ahead: [],
    learningLangs: ["en"],
    levels: [{ languageCode: "en", proficiencyLevel: "B1" }],
    languageCodeOf: (id) => LANGS[id],
    ...over,
  };
}

describe("pickSnakeItems", () => {
  it("builds the game from the learner's own words: words, phrasal verbs and idioms alike", () => {
    const picked = pickSnakeItems(
      source({
        due: [card("weather", "погода"), card("give up", "сдаваться"), card("break the ice", "растопить лёд")],
      }),
    );
    expect(picked?.items).toEqual([
      { entryId: expect.any(Number), answer: "weather", clue: "погода", clueLang: "ru", kind: "word" },
      { entryId: expect.any(Number), answer: "give up", clue: "сдаваться", clueLang: "ru", kind: "phrasal_verb" },
      {
        entryId: expect.any(Number),
        answer: "break the ice",
        clue: "растопить лёд",
        clueLang: "ru",
        kind: "expression",
      },
    ]);
  });

  it("puts words due for review ahead of words not yet due, and stops at a game's worth", () => {
    const due = ["bottle", "friend", "quiet"].map((w) => card(w, "x"));
    const ahead = ["train", "money", "house"].map((w) => card(w, "x"));
    const picked = pickSnakeItems(source({ due, ahead }), 4);
    expect(picked?.items.map((i) => i.answer)).toEqual(["bottle", "friend", "quiet", "train"]);
  });

  it("opens with the words missed in an earlier game, the last missed first, before new ones of the learner's own", () => {
    const [known, late, fresh] = ["bottle", "friend", "quiet"].map((w) => card(w, "x")) as [
      SrsDueVocabularyCard,
      SrsDueVocabularyCard,
      SrsDueVocabularyCard,
    ];
    const starter = (id: string) => ({ id, text: id, translation: "x", kind: "word", pos: "noun" }) as StarterWord;
    const picked = pickSnakeItems(
      source({
        due: [fresh],
        ahead: [known, late],
        played: [{ entryId: late.entryId, starterId: null, lang: "en" }],
        seen: [known.entryId],
        seenStarters: ["money"],
        again: [known.entryId, late.entryId],
        againStarters: ["money"],
        startersFor: () => [starter("train"), starter("money")],
      }),
    );
    expect(picked?.items.map((i) => i.answer)).toEqual(["friend", "bottle", "money", "quiet", "train"]);
  });

  it("lets in only the words that fit the learner's stated level", () => {
    const due = [card("bottle", "бутылка"), card("weather", "погода"), card("neighbour", "сосед")];
    const answers = (level: string) =>
      pickSnakeItems(source({ due, levels: [{ languageCode: "en", proficiencyLevel: level }] }))?.items.map(
        (i) => i.answer,
      );
    expect(answers("A1")).toEqual(["bottle"]);
    expect(answers("B1")).toEqual(["bottle", "weather"]);
    expect(answers("C1")).toEqual(["bottle", "weather", "neighbour"]);
  });

  it("plays a language with no stated level at B1", () => {
    const picked = pickSnakeItems(source({ due: [card("weather", "погода")], levels: [] }));
    expect(picked?.level).toBe("B1");
    expect(picked?.items).toHaveLength(1);
  });

  it("spells the side in the studied language even when the word was saved the other way round", () => {
    const reversed = card("сдаваться", "give up", { sourceLangId: 2, targetLangId: 1 });
    expect(pickSnakeItems(source({ due: [reversed] }))?.items[0]).toMatchObject({
      answer: "give up",
      clue: "сдаваться",
    });
  });

  it("leaves out sentences and cards with no studied language on either side", () => {
    const sentence = card("I would like tea", "я бы выпил чаю", { inputType: "sentence" });
    const foreign = card("Wetter", "погода", { sourceLangId: 3 });
    expect(pickSnakeItems(source({ due: [sentence, foreign] }))).toBeNull();
  });

  it("leaves out a word whose clue is a whole explanation", () => {
    const explained = card("weather", "состояние атмосферы в данном месте в данное время суток");
    expect(pickSnakeItems(source({ due: [explained, card("bottle", "бутылка")] }))?.items.map((i) => i.answer)).toEqual(
      ["bottle"],
    );
  });

  it("offers each dictionary entry once even when it is due in several languages", () => {
    const first = card("weather", "погода");
    const twin = { ...card("weather", "Wetter"), entryId: first.entryId, targetLangId: 3 };
    expect(pickSnakeItems(source({ due: [first, twin] }))?.items).toHaveLength(1);
  });

  it("plays one language per game: the studied one with the most fitting words, the main one on a tie", () => {
    const en = [card("weather", "погода")];
    const de = ["Wetter", "Flasche"].map((w) => card(w, "x", { sourceLangId: 3 }));
    const both = { learningLangs: ["en", "de"], levels: [] };
    expect(pickSnakeItems(source({ ...both, due: [...en, ...de] }))?.languageCode).toBe("de");
    expect(pickSnakeItems(source({ ...both, due: [...en, de[0] as SrsDueVocabularyCard] }))?.languageCode).toBe("en");
  });

  it("clues a word in the native language even when its card in another studied language comes first", () => {
    const de = card("weather", "Wetter", { targetLangId: 3 });
    const ru = { ...card("weather", "погода"), entryId: de.entryId };
    const picked = pickSnakeItems(source({ nativeLang: "ru", learningLangs: ["en", "de"], due: [de, ru] }));
    expect(picked?.items).toEqual([expect.objectContaining({ answer: "weather", clue: "погода" })]);
  });

  it("never clues a word in another studied language: its native meaning or no word at all", () => {
    const toGerman = card("weather", "Wetter", { targetLangId: 3 });
    const studied = { nativeLang: "ru", learningLangs: ["en", "de"], language: "en" };
    const explained = { ...toGerman, nativeMeaning: "погода" };
    expect(pickSnakeItems(source({ ...studied, due: [explained] }))?.items).toEqual([
      expect.objectContaining({ answer: "weather", clue: "погода", clueLang: "ru" }),
    ]);
    expect(pickSnakeItems(source({ ...studied, due: [toGerman] }))).toBeNull();
  });

  it("brings words not played yet first on another round, then repeats the rest", () => {
    const due = ["bottle", "friend", "quiet"].map((w) => card(w, "x"));
    const seen = due.slice(0, 2).map((c) => c.entryId);
    const picked = pickSnakeItems(source({ due, seen }));
    expect(picked?.items.map((i) => i.answer)).toEqual(["quiet", "bottle", "friend"]);
  });

  it("deals new words, ready-made ones too, before those of earlier days, which come back the longest ago first", () => {
    const starter = (text: string) => ({
      id: text,
      kind: "word" as const,
      pos: "noun" as const,
      text,
      translation: "x",
    });
    const [bottle, friend, quiet] = ["bottle", "friend", "quiet"].map((w) => card(w, "x")) as [
      SrsDueVocabularyCard,
      SrsDueVocabularyCard,
      SrsDueVocabularyCard,
    ];
    const entry = ({ entryId }: SrsDueVocabularyCard) => ({ entryId, starterId: null, lang: "en" });
    const ready = (starterId: string, lang: string) => ({ entryId: null, starterId, lang });
    const answers = (over: Partial<SnakeCandidates>) =>
      pickSnakeItems(source({ startersFor: () => ["house", "train"].map(starter), ...over }))?.items.map(
        (i) => i.answer,
      );
    const played = [entry(quiet), ready("house", "en"), entry(bottle), ready("train", "de")];
    expect(answers({ ahead: [bottle, friend, quiet], played })).toEqual([
      "friend",
      "train",
      "quiet",
      "house",
      "bottle",
    ]);
    // Its schedule asked for the word again, whatever was played before.
    expect(answers({ due: [bottle], ahead: [friend], played })).toEqual(["bottle", "friend", "train", "house"]);
    expect(answers({ due: [bottle], ahead: [friend], played, seen: [bottle.entryId] })?.at(-1)).toBe("bottle");
    // Unless the game lets the words played last rest: only "bottle" is among the last two.
    expect(answers({ due: [quiet, bottle], ahead: [friend], played, resting: 2 })).toEqual([
      "quiet",
      "friend",
      "train",
      "house",
      "bottle",
    ]);
  });

  it("plays the language the learner chose, and ignores one they do not study", () => {
    const due = [card("weather", "погода"), ...["Wetter", "Flasche"].map((w) => card(w, "x", { sourceLangId: 3 }))];
    const both = { learningLangs: ["en", "de"], levels: [], due };
    expect(pickSnakeItems(source({ ...both, language: "en" }))?.languageCode).toBe("en");
    expect(pickSnakeItems(source({ ...both, language: "ja" }))?.languageCode).toBe("de");
  });

  it("fills a small dictionary up with ready-made words after the learner's own, never the same word twice", () => {
    const starter = (text: string) => ({
      id: text,
      kind: "word" as const,
      pos: "noun" as const,
      text,
      translation: "x",
    });
    const startersFor = () => ["weather", "bottle", "friend", "quiet"].map(starter);
    const picked = pickSnakeItems(source({ nativeLang: "ru", due: [card("weather", "погода")], startersFor }), 3);
    expect(picked?.items).toEqual([
      expect.objectContaining({ answer: "weather", entryId: expect.any(Number) }),
      { entryId: null, starterId: "bottle", answer: "bottle", clue: "x", clueLang: "ru", kind: "word" },
      { entryId: null, starterId: "friend", answer: "friend", clue: "x", clueLang: "ru", kind: "word" },
    ]);
    expect(pickSnakeItems(source({ startersFor }))?.items).toHaveLength(4);
  });

  it("gives nothing to play for an empty dictionary and a language without ready-made words", () => {
    expect(pickSnakeItems(source({}))).toBeNull();
  });
});
