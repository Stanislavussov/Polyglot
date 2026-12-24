/**
 * Spec — which word a learner meets today:
 *
 * 1. The word is of their level; an unknown or missing level gets B1.
 * 2. It stays the same all day in the learner's own timezone and changes at their midnight.
 * 3. With several languages they take turns, and each still goes through all 60 words.
 * 4. No word: nothing is learned but the native language, or a language has no prepared words.
 * 5. A word is named by id only in a language the learner studies.
 */
import { describe, expect, it } from "vitest";
import { dailyWordRows } from "./daily-words.js";
import { findWordOfDay, type WordOfDayDeps, wordOfDay } from "./word-of-day.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const NOON = new Date("2026-12-24T12:00:00Z");
const TABLE = dailyWordRows().map((row, i) => ({ ...row, id: i + 1 }));

function learner(over: { learningLangs?: string[]; nativeLang?: string; timezone?: string; levels?: string[][] } = {}) {
  const { learningLangs = ["de"], nativeLang = "ru", timezone = "UTC", levels = [["de", "A1"]] } = over;
  return {
    userRepository: {
      getSettings: async () => ({ learningLangs, nativeLang, timezone }),
      getLanguageLevels: async () =>
        levels.map(([languageCode, proficiencyLevel]) => ({ languageCode, proficiencyLevel })),
    },
    wordOfDayRepository: {
      findByTurn: async (level: string, position: number) =>
        TABLE.find((row) => row.level === level && row.position === position) ?? null,
      findById: async (id: number) => TABLE.find((row) => row.id === id) ?? null,
    },
  } as unknown as WordOfDayDeps;
}

const levelOf = (id: number | undefined) => TABLE.find((row) => row.id === id)?.level;

describe("wordOfDay", () => {
  it("matches the learner's level, and B1 without a known one", async () => {
    expect(levelOf((await wordOfDay(learner(), 1, NOON))?.id)).toBe("A1");
    expect(levelOf((await wordOfDay(learner({ levels: [["de", " c2 "]] }), 1, NOON))?.id)).toBe("C2");
    expect(levelOf((await wordOfDay(learner({ levels: [] }), 1, NOON))?.id)).toBe("B1");
  });

  it("changes at the learner's own midnight", async () => {
    const prague = learner({ timezone: "Europe/Prague" });
    const at = async (iso: string) => (await wordOfDay(prague, 1, new Date(iso)))?.id;
    expect(await at("2026-12-23T23:30:00Z")).toBe(await at("2026-12-24T22:30:00Z"));
    expect(await at("2026-12-24T23:30:00Z")).not.toBe(await at("2026-12-24T22:30:00Z"));
  });

  it("gives two languages turns and all their words to each", async () => {
    const both = learner({ learningLangs: ["de", "en"], levels: [] });
    const met: Record<string, Set<number>> = { de: new Set(), en: new Set() };
    for (let day = 0; day < 120; day++) {
      const word = await wordOfDay(both, 1, new Date(NOON.getTime() + day * DAY_MS));
      if (word) met[word.lang]?.add(word.id);
    }
    expect([met.de?.size, met.en?.size]).toEqual([60, 60]);
  });

  it("stays silent when the languages have no word", async () => {
    expect(await wordOfDay(learner({ learningLangs: ["ru"] }), 1, NOON)).toBeNull();
    expect(await wordOfDay(learner({ learningLangs: ["ja"] }), 1, NOON)).toBeNull();
    expect(await wordOfDay(learner({ learningLangs: [] }), 1, NOON)).toBeNull();
  });

  it("names a word by id only in a studied language", async () => {
    expect(await findWordOfDay(learner(), 1, 1, "de")).toMatchObject({
      text: "die Schwester",
      translations: [{ lang: "ru", text: "сестра" }],
    });
    expect(await findWordOfDay(learner(), 1, 1, "en")).toBeNull();
    expect(await findWordOfDay(learner(), 1, 99_999, "de")).toBeNull();
  });
});
