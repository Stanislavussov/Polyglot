import { MEME_LEVELS, type Meme, type MemeLevel, memeTexts } from "@polyglot/core/memes";
import { type KidsKnowledge as Knowledge, toRepeat } from "./kids-memory";
import type { GoalLevel } from "./types";

const PER_ROUND = 5;
/** Old ones among the new: a round of repeats alone would stop being fun. */
const REPEATS_PER_ROUND = 2;

export type Random = () => number;

function shuffled<T>(items: readonly T[], random: Random): T[] {
  return items
    .map((item) => ({ item, at: random() }))
    .sort((a, b) => a.at - b.at)
    .map(({ item }) => item);
}

/** How far a meme is from the learner; a harder one counts as further than an easier one. */
function distance(level: MemeLevel, goal: GoalLevel): number {
  const at = (MEME_LEVELS as readonly string[]).indexOf(goal);
  // Below the first level there are memes for, the first is the nearest; above the last, the last.
  const own = at >= 0 ? at : goal === "A1" ? 0 : MEME_LEVELS.length - 1;
  const gap = MEME_LEVELS.indexOf(level) - own;
  return gap > 0 ? gap * 2 : Math.max(0, -gap * 2 - 1);
}

/** The next round: a few whose time has come, then new ones nearest to the learner's level, then those that wait longest. */
export function dealMemes(
  all: readonly Meme[],
  knowledge: Knowledge,
  day: number,
  goal: GoalLevel,
  random: Random,
): readonly Meme[] {
  const byId = new Map(all.map((meme) => [meme.id, meme]));
  const due = toRepeat(knowledge, day).flatMap((id) => byId.get(id) ?? []);
  const fresh = shuffled(
    all.filter(({ id }) => !knowledge[id]),
    random,
  ).sort((a, b) => distance(a.level, goal) - distance(b.level, goal));
  const later = all
    .filter(({ id }) => (knowledge[id]?.due ?? 0) > day)
    .sort((a, b) => (knowledge[a.id]?.due ?? 0) - (knowledge[b.id]?.due ?? 0));
  const repeats = due.slice(0, REPEATS_PER_ROUND);
  const rest = [...fresh, ...due.slice(REPEATS_PER_ROUND), ...later];
  return shuffled([...repeats, ...rest.slice(0, PER_ROUND - repeats.length)], random);
}

export interface MemeAnswer {
  text: string;
  right: boolean;
}

/** The meaning, what it would mean word for word, and the meaning of another meme's phrase. */
export function answersFor(meme: Meme, all: readonly Meme[], lang: string, random: Random): readonly MemeAnswer[] {
  const own = memeTexts(meme, lang);
  const decoy = all.find(({ id }) => id === meme.decoy);
  const wrong = [own.trap, ...(decoy ? [memeTexts(decoy, own.lang).meaning] : [])];
  return shuffled([{ text: own.meaning, right: true }, ...wrong.map((text) => ({ text, right: false }))], random);
}

/** A caption cut around the phrase it teaches. */
export function aroundPhrase(text: string, phrase: string): readonly [before: string, phrase: string, after: string] {
  const at = text.indexOf(phrase);
  return at < 0 ? [text, "", ""] : [text.slice(0, at), phrase, text.slice(at + phrase.length)];
}

const KEY = "polyglot.memes";

/** When each meme comes back, by its id. Kept on this device only. */
export function loadKnownMemes(): Knowledge {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return saved && typeof saved === "object" && !Array.isArray(saved) ? (saved as Knowledge) : {};
  } catch {
    return {};
  }
}

export function saveKnownMemes(knowledge: Knowledge): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(knowledge));
  } catch {
    // A full or blocked storage only means the next visit starts afresh.
  }
}
