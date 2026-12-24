/** The levels the game has passports for. A learner picks the one they want to learn, not the one they are at. */
export const CUSTOMS_LEVELS = ["B1", "B2", "C1"] as const;
export type CustomsLevel = (typeof CUSTOMS_LEVELS)[number];

export type CustomsLine = "meaning" | "example";

/** One word at the window: its passport shows a translation and an example, and one of them may be forged. */
export interface CustomsItem {
  /** The word itself: unique in its set, and what the client names it by. */
  id: string;
  /** The learner's dictionary entry for it; null while it is not saved. */
  entryId: number | null;
  meaning: string;
  example: string;
  forged: { line: CustomsLine; text: string } | null;
  /** Said after the answer, in the native language. */
  note: string;
}

export type CustomsChoice = "pass" | CustomsLine;
export type CustomsResult = "right" | "missed";

/** Plain JSON: the server deals it, the browser plays it. */
export interface CustomsSession {
  /** The words dealt, then those missed on their first try, once more each. */
  items: CustomsItem[];
  /** How many words were dealt: what stands after them is a second try. */
  dealt: number;
  index: number;
  /** How the first try at each dealt word went. */
  results: CustomsResult[];
}

/** Passports exist only where somebody wrote them: a false friend is false for one native language alone. */
const PAIRS: readonly (readonly [learning: string, native: string])[] = [["en", "ru"]];

/** The studied language the game can be played in, or null when there is no set for this learner. */
export function customsLanguage(learningLangs: readonly string[], nativeLang: string | undefined): string | null {
  return PAIRS.find(([learning, native]) => native === nativeLang && learningLangs.includes(learning))?.[0] ?? null;
}

export function createCustomsSession(items: readonly CustomsItem[]): CustomsSession {
  return { items: [...items], dealt: items.length, index: 0, results: [] };
}

/** What the passport says on a line, forged or not. */
export function shownLine(item: CustomsItem, line: CustomsLine): string {
  return item.forged?.line === line ? item.forged.text : item[line];
}

export function customsFinished(session: CustomsSession): boolean {
  return session.index >= session.items.length;
}

/** A word missed on its first try stands in the queue again; on the second it goes, right or wrong. */
export function playCustoms(
  session: CustomsSession,
  choice: CustomsChoice,
): { session: CustomsSession; result: CustomsResult | null } {
  const item = session.items[session.index];
  if (!item) return { session, result: null };
  const result: CustomsResult = choice === (item.forged?.line ?? "pass") ? "right" : "missed";
  const first = session.index < session.dealt;
  return {
    session: {
      ...session,
      index: session.index + 1,
      items: first && result === "missed" ? [...session.items, item] : session.items,
      results: first ? [...session.results, result] : session.results,
    },
    result,
  };
}
