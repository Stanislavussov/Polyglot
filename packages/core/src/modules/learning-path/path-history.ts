import type { LearningPathRepository } from "../../ports/learning-path.repository.js";
import type { PathDeedKept, PathJournalRepository, SceneLineKept } from "../../ports/path-journal.repository.js";
import type { PlacementRepository, PlacementResult } from "../../ports/placement.repository.js";
import type { StudiedWords, VocabularyRepository } from "../../ports/vocabulary.repository.js";
import type { SupportedLang } from "../i18n/types.js";
import { localDayBounds, localDayKey, localMidnight } from "../momentum/momentum.math.js";
import { placementLean } from "../placement/placement.js";
import { PLACEMENT_OWN, placementSummary } from "../placement/placement.service.js";
import { doneSkills, findSkill, skillTextLang } from "./map/map.js";

export interface PathHistoryDeps {
  placementRepository: Pick<PlacementRepository, "all">;
  pathJournalRepository: Pick<PathJournalRepository, "between">;
  learningPathRepository: Pick<LearningPathRepository, "list">;
  vocabularyRepository: Pick<VocabularyRepository, "listStudied">;
}

export type PathHistoryItem =
  | { kind: "level"; lang: string; title: string; text: string }
  /** Counted as the plan of a day counts them. */
  | { kind: "repeated" | "learnt" | "saved"; lang: string; words: string[] }
  | {
      kind: "scene";
      lang: string;
      skill: string;
      title: string;
      aims: { aim: string; said: string }[];
      better: { said: string; say: string }[];
      lines: SceneLineKept[];
    }
  | { kind: "step"; lang: string; skill: string; title: string }
  | { kind: "week" | "month"; lang: string; text: string };

export interface PathHistoryDay {
  /** `YYYY-MM-DD` on the learner's calendar. */
  day: string;
  items: PathHistoryItem[];
}

export interface PathHistory {
  /** `YYYY-MM`. */
  month: string;
  /** The month before it, while the climb had begun by then. */
  earlier: string | null;
  /** The newest first; a day with nothing done is not there. */
  days: PathHistoryDay[];
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
export const isMonthKey = (value: string): boolean => MONTH.test(value);

function monthBefore(month: string): string {
  const [year = 0, number = 1] = month.split("-").map(Number);
  return number === 1 ? `${year - 1}-12` : `${year}-${String(number - 1).padStart(2, "0")}`;
}

/** Everything done on the climb in one month, from the day the first level was found. */
export async function pathHistory(
  deps: PathHistoryDeps,
  userId: number,
  {
    timezone,
    interfaceLang,
    now,
    month,
  }: { timezone: string; interfaceLang: SupportedLang; now: Date; month?: string },
): Promise<PathHistory> {
  const thisMonth = localDayKey(timezone, now).slice(0, 7);
  const asked = month && month < thisMonth ? month : thisMonth;
  const levels = await deps.placementRepository.all(userId);
  const begun = levels[0]?.takenAt;
  const firstMonth = begun && localDayKey(timezone, begun).slice(0, 7);
  if (!begun || !firstMonth || asked < firstMonth) return { month: asked, earlier: null, days: [] };

  const [year = 0, number = 1] = asked.split("-").map(Number);
  const opening = localMidnight(timezone, year, number, 1);
  const { start: firstDay } = localDayBounds(timezone, begun);
  const start = firstDay > opening ? firstDay : opening;
  const end = localMidnight(timezone, year, number + 1, 1);
  const climbed = [...new Set(levels.map(({ lang }) => lang))];
  const [deeds, words, states] = await Promise.all([
    deps.pathJournalRepository.between(userId, start, end),
    Promise.all(
      climbed.map(async (lang) => ({
        lang,
        studied: await deps.vocabularyRepository.listStudied(userId, { start, end }, lang),
      })),
    ),
    deps.learningPathRepository.list(userId),
  ]);
  const dayOf = (at: Date) => localDayKey(timezone, at);
  // A level named in the settings is a choice, not something done that day.
  const taken = levels.filter(({ takenAt, answers }) => answers !== PLACEMENT_OWN && takenAt >= start && takenAt < end);
  const kept = new Map(states.map(({ lang, steps }) => [lang, doneSkills(steps)]));

  const days = new Map<string, PathHistoryItem[]>();
  const add = (day: string, item: PathHistoryItem) => days.set(day, [...(days.get(day) ?? []), item]);
  for (const result of taken) add(dayOf(result.takenAt), levelItem(result, interfaceLang));
  for (const { lang, studied } of words) {
    for (const [day, item] of wordItems(lang, studied, dayOf)) add(day, item);
  }
  for (const { lang, at, deed } of lastTicks(deeds, kept)) {
    const item = deedItem(lang, deed, interfaceLang);
    if (item) add(dayOf(at), item);
  }
  return {
    month: asked,
    earlier: asked > firstMonth ? monthBefore(asked) : null,
    days: [...days].map(([day, items]) => ({ day, items })).sort((a, b) => b.day.localeCompare(a.day)),
  };
}

function levelItem(result: PlacementResult, interfaceLang: SupportedLang): PathHistoryItem {
  return { kind: "level", lang: result.lang, ...placementSummary(result, interfaceLang, placementLean(result)) };
}

/** By the rules of the day's plan: learnt on the day it was first recalled, repeated on any later day, once a day. */
function wordItems(
  lang: string,
  { saved, answered }: StudiedWords,
  dayOf: (at: Date) => string,
): [string, PathHistoryItem][] {
  const byDay = () => new Map<string, Set<string>>();
  const lists = { repeated: byDay(), learnt: byDay(), saved: byDay() };
  const put = (kind: keyof typeof lists, day: string, word: string) =>
    lists[kind].set(day, (lists[kind].get(day) ?? new Set()).add(word));
  for (const { word, at, knownSince } of answered) {
    const day = dayOf(at);
    const known = knownSince && dayOf(knownSince);
    if (known && known <= day) put(known === day ? "learnt" : "repeated", day, word);
  }
  for (const { word, at } of saved) put("saved", dayOf(at), word);
  return (["repeated", "saved", "learnt"] as const).flatMap((kind) =>
    [...lists[kind]].map(([day, words]): [string, PathHistoryItem] => [day, { kind, lang, words: [...words] }]),
  );
}

/** A tick taken back is no step, and one put on, off and on again is one. */
function lastTicks(deeds: PathDeedKept[], done: ReadonlyMap<string, ReadonlySet<string>>): PathDeedKept[] {
  const same = (a: PathDeedKept, b: PathDeedKept) =>
    a.lang === b.lang && a.deed.kind === "step" && b.deed.kind === "step" && a.deed.skill === b.deed.skill;
  return deeds.filter(
    (kept, index) =>
      kept.deed.kind !== "step" ||
      (done.get(kept.lang)?.has(kept.deed.skill) && !deeds.slice(index + 1).some((later) => same(kept, later))),
  );
}

function deedItem(lang: string, deed: PathDeedKept["deed"], interfaceLang: SupportedLang): PathHistoryItem | null {
  if ("text" in deed) return { kind: deed.kind, lang, text: deed.text };
  const text = findSkill(deed.skill)?.skill.text[skillTextLang(interfaceLang)];
  if (!text) return null;
  const { skill } = deed;
  if (deed.kind === "step") return { kind: "step", lang, skill, title: text.title };
  const aims = text.aims.flatMap((aim, index) => (deed.said[index] ? [{ aim, said: deed.said[index] }] : []));
  return { kind: "scene", lang, skill, title: text.title, aims, better: deed.better, lines: deed.lines ?? [] };
}
