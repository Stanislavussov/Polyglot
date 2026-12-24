/**
 * Spec — which word a learner meets today:
 *
 * 1. The word is of the level they want to reach; an unknown or missing level gets B1.
 * 2. It stays the same all day in the learner's own timezone and changes at their midnight.
 * 3. With several languages they take turns, and each still goes through all 60 words.
 * 4. No word: nothing is learned but the native language, or a language has no prepared words.
 * 5. A word met before (saved, looked up) is never the word of the day, whatever its article or case.
 * 6. Saving today's word does not change it; a new goal level does, at once.
 * 7. A shown word rests for 30 days. When the level has no other new word, the next level up fills in; when every
 *    level is used up, the goal level starts over instead of showing nothing.
 * 8. A word is named by id only in a language the learner studies.
 */
import { describe, expect, it } from "vitest";
import type { ShownDailyWord } from "../../ports/word-of-day.repository.js";
import { dailyWordRows } from "./daily-words.js";
import { findWordOfDay, type WordOfDayDeps, wordOfDay } from "./word-of-day.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const NOON = new Date("2026-12-24T12:00:00Z");
const TABLE = dailyWordRows().map((row, i) => ({ ...row, id: i + 1 }));

interface Learner {
  learningLangs?: string[];
  nativeLang?: string;
  timezone?: string;
  levels?: string[][];
  met?: string[];
}

function learner(over: Learner = {}) {
  const { learningLangs = ["de"], nativeLang = "ru", timezone = "UTC", levels = [["de", "A1"]], met = [] } = over;
  const shownOn = new Map<string, ShownDailyWord>();
  return {
    userRepository: {
      getSettings: async () => ({ learningLangs, nativeLang, timezone }),
      getLanguageLevels: async () =>
        levels.map(([languageCode, proficiencyLevel]) => ({ languageCode, proficiencyLevel })),
    },
    wordOfDayRepository: {
      listTexts: async (level: string, lang: string) =>
        TABLE.flatMap(({ id, position, texts, ...row }) =>
          row.level === level && texts[lang] ? [{ id, position, text: texts[lang] }] : [],
        ),
      findById: async (id: number) => TABLE.find((row) => row.id === id) ?? null,
      findShown: async (_userId: number, day: string) => shownOn.get(day) ?? null,
      listLastShown: async (_userId: number, lang: string, before: string) => {
        const last = new Map<number, string>();
        for (const [day, shown] of [...shownOn].sort(([a], [b]) => a.localeCompare(b))) {
          if (shown.lang === lang && day < before) last.set(shown.dailyWordId, day);
        }
        return [...last].map(([dailyWordId, day]) => ({ dailyWordId, day }));
      },
      markShown: async (_userId: number, day: string, shown: ShownDailyWord) => void shownOn.set(day, shown),
      listMetTexts: async () => met,
    },
  } as unknown as WordOfDayDeps;
}

const germanOf = (level: string) => TABLE.filter((row) => row.level === level).map((row) => row.texts.de as string);
const onDay = (deps: WordOfDayDeps, day: number) => wordOfDay(deps, 1, new Date(NOON.getTime() + day * DAY_MS));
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

  it("skips words met before, whatever their article or case", async () => {
    const usual = await wordOfDay(learner(), 1, NOON);
    const bare = usual?.text.replace(/^(der|die|das) /, "").toUpperCase() ?? "";
    const other = await wordOfDay(learner({ met: [bare] }), 1, NOON);
    expect(other?.text).not.toBe(usual?.text);
    expect(levelOf(other?.id)).toBe("A1");
  });

  it("keeps today's word once it is saved, and never brings it back", async () => {
    const met: string[] = [];
    const deps = learner({ met });
    const today = await onDay(deps, 0);
    met.push(today?.text ?? "");
    expect((await onDay(deps, 0))?.id).toBe(today?.id);
    for (let day = 1; day <= 130; day++) expect((await onDay(deps, day))?.id).not.toBe(today?.id);
  });

  it("follows a new goal level the same day", async () => {
    const levels = [["de", "A1"]];
    const deps = learner({ levels });
    expect(levelOf((await onDay(deps, 0))?.id)).toBe("A1");
    levels[0] = ["de", "B2"];
    expect(levelOf((await onDay(deps, 0))?.id)).toBe("B2");
  });

  it("goes one level up while the few words left at the goal level rest", async () => {
    const [last, ...met] = germanOf("A1");
    const deps = learner({ met });
    const days = [await onDay(deps, 0), await onDay(deps, 1), await onDay(deps, 30)];
    expect(days.map((word) => levelOf(word?.id))).toEqual(["A1", "A2", "A2"]);
    expect(days[0]?.text).toBe(last);
    expect((await onDay(deps, 31))?.text).toBe(last);
  });

  it("starts the goal level over when no new word is left anywhere", async () => {
    const deps = learner({ levels: [["de", "C2"]], met: germanOf("C2") });
    const [first, second] = [await onDay(deps, 0), await onDay(deps, 1)];
    expect([levelOf(first?.id), levelOf(second?.id)]).toEqual(["C2", "C2"]);
    expect(second?.id).not.toBe(first?.id);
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
