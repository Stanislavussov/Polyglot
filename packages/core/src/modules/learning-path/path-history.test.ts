/**
 * Spec — the history of the climb, a month at a time:
 * - it begins on the day the first level was found; what was done earlier that day counts, the days before do not;
 * - the newest day first, no empty days; the month before is offered only while the climb had begun by then;
 * - days are the learner's own: late in the evening is still today;
 * - a word is learnt on the day it was first recalled, repeated on any later one, and named once a day; a word missed
 *   and never known yet is neither;
 * - words are told apart by the languages climbed, and those of a language not climbed are not there;
 * - a scene shows each aim with the learner's own words, what was better said another way, and the talk if it was kept;
 * - a skill ticked by hand is there while the tick stands, once, on the day of the last tick;
 * - a level found and the summaries stand among the rest; a level the learner named in the settings does not.
 */
import { describe, expect, it } from "vitest";
import type { PathDeedKept } from "../../ports/path-journal.repository.js";
import type { PlacementResult } from "../../ports/placement.repository.js";
import type { StudiedWords } from "../../ports/vocabulary.repository.js";
import { findSkill } from "./map/map.js";
import { pathHistory } from "./path-history.js";

const at = (time: string) => new Date(`${time}Z`);
const level = (takenAt: Date): PlacementResult => ({
  userId: 1,
  lang: "en",
  from: "A2",
  to: "B1",
  answers: "new",
  missed: [],
  takenAt,
});

interface Kept {
  levels?: PlacementResult[];
  deeds?: PathDeedKept[];
  words?: Partial<StudiedWords>;
  /** Of the other language climbed. */
  german?: Partial<StudiedWords>;
  steps?: string[];
}

function read(
  { levels = [level(at("2026-11-10T09:00"))], deeds = [], words: english = {}, german = {}, steps = [] }: Kept,
  month?: string,
) {
  const inside = (start: Date, end: Date) => (item: { at: Date }) => item.at >= start && item.at < end;
  return pathHistory(
    {
      placementRepository: { all: async () => levels },
      pathJournalRepository: { between: async (_, from, to) => deeds.filter(inside(from, to)) },
      learningPathRepository: {
        list: async () => [
          {
            lang: "en",
            minutes: 30,
            steps,
            practicedOn: null,
            startedOn: null,
            advisedAt: null,
            advice: null,
            monthAt: null,
            month: null,
            note: null,
            shortDays: null,
            shortFrom: null,
          },
        ],
      },
      vocabularyRepository: {
        listStudied: async (_, { start, end }, lang) => {
          const words = lang === "en" ? english : german;
          return {
            saved: (words.saved ?? []).filter(inside(start, end)),
            answered: (words.answered ?? []).filter(inside(start, end)),
          };
        },
      },
    },
    1,
    { timezone: "Europe/Prague", interfaceLang: "en", now: at("2026-12-26T12:00"), ...(month ? { month } : {}) },
  );
}

describe("the history of the climb", () => {
  it("is empty before a level is found", async () => {
    expect(await read({ levels: [] })).toEqual({ month: "2026-12", earlier: null, days: [] });
  });

  it("goes back by months to the one the climb began in, and no further", async () => {
    expect(await read({})).toMatchObject({ month: "2026-12", earlier: "2026-11", days: [] });
    expect(await read({}, "2026-11")).toMatchObject({ month: "2026-11", earlier: null, days: [{ day: "2026-11-10" }] });
    expect(await read({}, "2026-10")).toEqual({ month: "2026-10", earlier: null, days: [] });
    expect(await read({}, "2027-05")).toMatchObject({ month: "2026-12" });
    expect(await read({ levels: [level(at("2025-12-31T09:00"))] }, "2026-01")).toMatchObject({ earlier: "2025-12" });
  });

  it("begins with the day of the first level, the whole of it", async () => {
    const saved = [
      { word: "before", at: at("2026-11-09T20:00") },
      { word: "that morning", at: at("2026-11-10T06:00") },
    ];
    const { days } = await read({ words: { saved } }, "2026-11");
    expect(days).toEqual([
      {
        day: "2026-11-10",
        items: [
          { kind: "level", lang: "en", title: expect.any(String), text: expect.any(String) },
          { kind: "saved", lang: "en", words: ["that morning"] },
        ],
      },
    ]);
  });

  it("says nothing of a level only named in the settings", async () => {
    const levels = [level(at("2026-11-10T09:00")), { ...level(at("2026-11-12T09:00")), answers: "own" }];
    expect((await read({ levels }, "2026-11")).days.map(({ day }) => day)).toEqual(["2026-11-10"]);
  });

  it("puts words on the learner's own days, learnt first and repeated after", async () => {
    const knownSince = at("2026-12-01T22:30");
    const answered = [
      { word: "ridge", at: knownSince, knownSince },
      { word: "ridge", at: at("2026-12-02T08:00"), knownSince },
      { word: "ridge", at: at("2026-12-03T08:00"), knownSince },
      { word: "ridge", at: at("2026-12-03T09:00"), knownSince },
      { word: "missed", at: at("2026-12-03T09:00"), knownSince: null },
      { word: "missed at first", at: at("2026-12-03T09:00"), knownSince: at("2026-12-20T09:00") },
    ];
    expect((await read({ words: { answered } })).days).toEqual([
      { day: "2026-12-03", items: [{ kind: "repeated", lang: "en", words: ["ridge"] }] },
      { day: "2026-12-02", items: [{ kind: "repeated", lang: "en", words: ["ridge"] }] },
      { day: "2026-12-01", items: [{ kind: "learnt", lang: "en", words: ["ridge"] }] },
    ]);
  });

  it("tells the words of the languages climbed apart", async () => {
    const words = { saved: [{ word: "ridge", at: at("2026-12-03T09:00") }] };
    const german = { saved: [{ word: "Gipfel", at: at("2026-12-03T10:00") }] };
    const english = level(at("2026-11-10T09:00"));
    const item = (lang: string, word: string) => ({ kind: "saved", lang, words: [word] });
    expect((await read({ words, german })).days[0]?.items).toEqual([item("en", "ridge")]);
    const levels = [english, { ...english, lang: "de" }];
    expect((await read({ words, german, levels })).days[0]?.items).toEqual([item("en", "ridge"), item("de", "Gipfel")]);
  });

  it("shows a scene with the learner's own words, and the summaries", async () => {
    const text = findSkill("B1.1.1")?.skill.text.en;
    const better = [{ said: "I have went", say: "I have gone" }];
    const lines = [{ role: "assistant" as const, content: "Hi!", meaning: "Привет!" }];
    const deeds: PathDeedKept[] = [
      {
        lang: "en",
        at: at("2026-12-05T10:00"),
        deed: { kind: "scene", skill: "B1.1.1", said: ["One", "Two", "Three"], better, lines },
      },
      { lang: "en", at: at("2026-12-05T11:00"), deed: { kind: "week", text: "A good week." } },
      { lang: "en", at: at("2026-12-06T11:00"), deed: { kind: "scene", skill: "Z9.9.9", said: [], better: [] } },
    ];
    expect((await read({ deeds })).days).toEqual([
      {
        day: "2026-12-05",
        items: [
          {
            kind: "scene",
            lang: "en",
            skill: "B1.1.1",
            title: text?.title,
            aims: text?.aims.map((aim, index) => ({ aim, said: ["One", "Two", "Three"][index] })),
            better,
            lines,
          },
          { kind: "week", lang: "en", text: "A good week." },
        ],
      },
    ]);
  });

  it("keeps a tick made by hand while it stands, on the day of the last one", async () => {
    const tick = (time: string, skill = "B1.1.2"): PathDeedKept => ({
      lang: "en",
      at: at(time),
      deed: { kind: "step", skill },
    });
    const deeds = [tick("2026-12-04T10:00"), tick("2026-12-07T10:00"), tick("2026-12-08T10:00", "B1.1.3")];
    expect((await read({ deeds, steps: ["B1.1.2"] })).days).toEqual([
      { day: "2026-12-07", items: [{ kind: "step", lang: "en", skill: "B1.1.2", title: expect.any(String) }] },
    ]);
  });
});
