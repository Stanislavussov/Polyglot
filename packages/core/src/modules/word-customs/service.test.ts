/**
 * Spec — dealing "Word customs":
 *
 * 1. There is a game only where a set exists: a Russian speaker who learns English. Everybody else gets null.
 * 2. The picked level is what is dealt; without one, the level of the language, rounded to the nearest set.
 * 3. A game has ten different words, some real and some fakes; four games pass before a word repeats.
 * 4. Words missed earlier come first. A fake met before may come back with a real passport.
 * 5. A word already in the dictionary comes with its entry, so it is not offered for saving again.
 * 6. Only a word of the set can be saved, with the set's own text.
 * 7. Every passport is well formed: a fake differs from the truth, and each word stands in one level only.
 */
import { describe, expect, it, vi } from "vitest";
import { type Passport, passports } from "./passports.js";
import {
  CUSTOMS_ITEMS_PER_GAME,
  type CustomsGame,
  type CustomsRequest,
  nearestLevel,
  saveCustomsWord,
  startWordCustoms,
} from "./service.js";
import { CUSTOMS_LEVELS } from "./session.js";

const NOW = new Date("2026-12-24T10:00:00Z");

interface Learner {
  nativeLang?: string;
  learningLangs?: string[];
  level?: string;
  saved?: Record<string, number>;
}
function learner({ nativeLang = "ru", learningLangs = ["cs", "en"], level = "B1", saved = {} }: Learner = {}) {
  return {
    userRepository: {
      getSettings: async () => ({ nativeLang, learningLangs }),
      getLanguageLevels: async () => [
        { languageCode: "cs", proficiencyLevel: "A1" },
        { languageCode: "en", proficiencyLevel: level },
      ],
    },
    languageCache: { getLang: (code: string) => ({ id: code === "en" ? 1 : 2, code }) },
    vocabularyRepository: {
      findByOriginalAndSource: vi.fn(async (_user: number, text: string) =>
        saved[text] ? { id: saved[text] } : undefined,
      ),
      create: vi.fn(),
    },
  } as unknown as Parameters<typeof startWordCustoms>[0] & Parameters<typeof saveCustomsWord>[0];
}

async function deal(who: Learner = {}, request: CustomsRequest = {}): Promise<CustomsGame> {
  const game = await startWordCustoms(learner(who), 1, NOW, request);
  if (!game) throw new Error("no game");
  return game;
}
const idsOf = (game: CustomsGame) => game.session.items.map(({ id }) => id);
const setOf = (level: (typeof CUSTOMS_LEVELS)[number]) => passports(level, "en", "ru");

describe("who the game is for", () => {
  it.each([
    { nativeLang: "uk" },
    { learningLangs: ["cs"] },
    { nativeLang: "en", learningLangs: ["ru"] },
  ])("has nothing for %o", async (who) => {
    expect(await startWordCustoms(learner(who), 1, NOW)).toBeNull();
  });
});

describe("the level", () => {
  it("is the one the learner wants to learn, whatever level they are at", async () => {
    const game = await deal({ level: "B1" }, { level: "C1" });
    expect(game).toMatchObject({ level: "C1", language: "en" });
    const wanted = new Set(setOf("C1").map(({ id }) => id));
    expect(idsOf(game).every((id) => wanted.has(id))).toBe(true);
  });

  it.each([
    ["A2", "B1"],
    ["b2", "B2"],
    ["C2", "C1"],
    [undefined, "B1"],
  ])("falls back from %s to %s", (stated, expected) => {
    expect(nearestLevel(stated)).toBe(expected);
  });
});

describe("a game", () => {
  it("mixes real passports with fakes", async () => {
    const items = (await deal()).session.items;
    expect(items).toHaveLength(CUSTOMS_ITEMS_PER_GAME);
    expect(items.filter(({ forged }) => !forged)).toHaveLength(4);
  });

  it("shows the whole set before a word comes back", async () => {
    const seen: string[] = [];
    for (let game = 0; game < 4; game += 1) seen.push(...idsOf(await deal({}, { seen })));
    expect(new Set(seen).size).toBe(40);
  });

  it("starts with the words missed before, though they were played last", async () => {
    const seen = setOf("B1").map(({ id }) => id);
    const again = ["stool", "explain", "in advance"];
    expect(idsOf(await deal({}, { seen, again }))).toEqual(expect.arrayContaining(again));
  });

  it("sometimes gives a fake met before a real passport, so its name alone tells nothing", async () => {
    const all = setOf("B1");
    const fakes = new Set(all.filter(({ forged }) => forged).map(({ id }) => id));
    const items: Passport[] = [];
    for (let turn = 0; turn < 6; turn += 1) {
      const seen = [...all.slice(turn), ...all.slice(0, turn)].map(({ id }) => id);
      items.push(...(await deal({}, { seen })).session.items.filter(({ id }) => fakes.has(id)));
    }
    expect(items.some(({ forged }) => forged)).toBe(true);
    expect(items.some(({ forged }) => !forged)).toBe(true);
  });

  it("knows the words that are in the dictionary already", async () => {
    const saved = Object.fromEntries(setOf("B1").map(({ id }, index) => [id, index + 100]));
    const { session } = await deal({ saved });
    expect(session.items.every(({ id, entryId }) => entryId === saved[id])).toBe(true);
    expect((await deal()).session.items.every(({ entryId }) => entryId === null)).toBe(true);
  });
});

describe("saving a word", () => {
  it("finds the entry the learner already has", async () => {
    expect(await saveCustomsWord(learner({ saved: { stool: 7 } }), { userId: 1, id: "stool" })).toBe(7);
  });

  it("takes nothing that is not in the set, and nothing from a learner of other languages", async () => {
    expect(await saveCustomsWord(learner(), { userId: 1, id: "any text at all" })).toBeNull();
    expect(await saveCustomsWord(learner({ nativeLang: "de" }), { userId: 1, id: "stool" })).toBeNull();
  });
});

describe("the English set for Russian speakers", () => {
  it.each(CUSTOMS_LEVELS)("has 16 real passports and 24 honest fakes at %s", (level) => {
    const all = setOf(level);
    expect(all).toHaveLength(40);
    expect(all.filter(({ forged }) => !forged)).toHaveLength(16);
    for (const { id, meaning, example, forged, note } of all) {
      expect(
        [id, meaning, example, note].every((text) => text.trim() === text && text !== ""),
        id,
      ).toBe(true);
      expect(meaning, id).toMatch(/[а-яё]/i);
      expect(example, id).toMatch(/^[A-Z][^а-яё]+[.!?]$/i);
      if (!forged) continue;
      expect(forged.text, id).not.toBe(forged.line === "meaning" ? meaning : example);
      expect(/[а-яё]/i.test(forged.text), id).toBe(forged.line === "meaning");
    }
  });

  it("holds every word once", () => {
    const ids = CUSTOMS_LEVELS.flatMap((level) => setOf(level).map(({ id }) => id));
    expect(new Set(ids).size).toBe(ids.length);
  });
});
