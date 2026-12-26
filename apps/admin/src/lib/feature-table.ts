import type { FeatureStatsRow } from "./api";

/** Blue is what people do, orange is what it costs, everywhere on the page. */
export const USE_COLOR = "#4f46e5";
export const COST_COLOR = "#ea580c";

const FEATURE_NAMES: Record<string, string> = {
  translation: "Translation",
  clarification: "Clarify / other meaning",
  etymology: "Etymology",
  pronunciation: "Pronunciation",
  voiceInput: "Voice input",
  dictionary: "Dictionary",
  wordPacks: "Word packs (publishing)",
  photo: "Words from a photo",
  photoTranslate: "Photo translation",
  extension: "Browser extension",
  friends: "Friends",
  sharedDictionaries: "Shared dictionaries",
  wordOfDay: "Word of the day",
  notifications: "Notifications",
  progress: "Progress",
  cardTemplate: "Card template",
  cards: "Cards",
  snake: "Game: snake",
  feed: "Game: feed",
  explain: "Game: explain it to the monster",
  run: "Game: run",
  lock: "Game: crack the code",
  radio: "Game: radio intercept",
  slope: "Game: word slope",
  memes: "English in memes",
  rules: "Grammar lessons",
  path: "Ascent",
  shortRoute: "Short route",
  kids: "Kids mode",
  pick: "Word picker",
  expressions: "Expressions",
  videos: "Videos",
  articles: "Articles",
  talk: "Live talk",
  lesson: "Lessons",
  grammar: "Grammar check",
  mentor: "Mentor",
  mistakes: "My mistakes",
  unattributed: "Not attributed",
};

/** A feature added in core shows under its key until it is named here. */
export const featureName = (key: string): string => FEATURE_NAMES[key] ?? key;

export const whole = (value: number): string => value.toLocaleString("en-US");
export const ratio = (part: number, all: number): number | null => (all > 0 ? part / all : null);
const NONE = "—";

/** Most calls cost a fraction of a cent; "$0.00" would read as free. */
export function money(value: number | null): string {
  if (value === null) return NONE;
  if (value === 0) return "$0";
  if (value >= 0.01) return `$${value.toFixed(2)}`;
  // Below a millionth `toPrecision` turns to "5e-8".
  return value < 0.000001 ? "< $0.000001" : `$${Number(value.toPrecision(2))}`;
}

/** An unpriced part makes the sum a lower bound, and it says so. */
export function costText(row: FeatureStatsRow): string {
  if (row.unpricedCalls > 0) return row.costUsd > 0 ? `at least ${money(row.costUsd)}` : "Price not known";
  return row.aiCalls === 0 ? "No AI" : money(row.costUsd);
}

export const tokens = (row: FeatureStatsRow): number => row.inputTokens + row.outputTokens;

const CHANNEL_NAMES: Record<string, string> = {
  web: "Website",
  bot: "Bot",
  extension: "Browser extension",
  background: "In the background",
};
export const channelName = (key: string): string => CHANNEL_NAMES[key] ?? key;

export interface FeatureColumn {
  key: string;
  label: string;
  about: string;
  /** What the column sorts by; null goes last. */
  value: (row: FeatureStatsRow) => number | null;
  text: (row: FeatureStatsRow) => string;
}

function column(
  key: string,
  label: string,
  about: string,
  value: FeatureColumn["value"],
  show: (value: number) => string = whole,
): FeatureColumn {
  const text = (row: FeatureStatsRow) => {
    const found = value(row);
    return found === null ? NONE : show(found);
  };
  return { key, label, about, value, text };
}

export const percent = (value: number): string => `${Math.round(value * 100)}%`;
/** A cost with an unpriced part is a lower bound, and says so. */
const withUnpriced = (base: FeatureColumn): FeatureColumn => ({
  ...base,
  text: (row) => (row.unpricedCalls > 0 ? (row.costUsd > 0 ? `≥ ${base.text(row)}` : "not known") : base.text(row)),
});

const USE_COLUMNS = [
  column("users", "People", "Different people who used it", (row) => row.users),
  column("uses", "Uses", "How many times it was used", (row) => row.uses),
  column(
    "perPerson",
    "Uses per person",
    "Uses divided by people",
    (row) => ratio(row.uses, row.users),
    (value) => value.toFixed(1),
  ),
  column(
    "returning",
    "Came back",
    "Share of people who used it on two days or more",
    (row) => ratio(row.returningUsers, row.users),
    percent,
  ),
];

const AI_COLUMNS = [
  column("aiCalls", "AI calls", "Requests to a model, repeated ones included", (row) => row.aiCalls),
  column("tokens", "Tokens", "Read and written by the models", tokens),
  withUnpriced(column("cost", "Cost", "By the prices on the AI Models page", (row) => row.costUsd, money)),
];

export const FEATURE_COLUMNS: FeatureColumn[] = [
  ...USE_COLUMNS,
  ...AI_COLUMNS,
  column(
    "tokensPerUse",
    "Tokens per use",
    "Tokens divided by uses",
    (row) => ratio(tokens(row), row.uses),
    (value) => whole(Math.round(value)),
  ),
  withUnpriced(
    column("costPerUse", "Cost per use", "Cost divided by uses", (row) => ratio(row.costUsd, row.uses), money),
  ),
];

const PER_PERSON = new Set(["users", "perPerson", "returning"]);
export const PERSON_COLUMNS = FEATURE_COLUMNS.filter(({ key }) => !PER_PERSON.has(key));

export const MODEL_COLUMNS: FeatureColumn[] = [
  ...AI_COLUMNS,
  column("failed", "Failed", "Share of calls that gave no answer", (row) => ratio(row.aiFailed, row.aiCalls), percent),
  column(
    "duration",
    "Average time",
    "From the request to the whole answer",
    (row) => row.avgDurationMs,
    (value) => `${(value / 1000).toFixed(1)} s`,
  ),
];

export function sortRows(rows: FeatureStatsRow[], by: FeatureColumn, descending: boolean): FeatureStatsRow[] {
  return [...rows].sort((a, b) => {
    const [x, y] = [by.value(a), by.value(b)];
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    return descending ? y - x : x - y;
  });
}

/** Every day of the window, so a day without uses is a gap in the chart and not a missing day. */
export function fillDays(
  rows: FeatureStatsRow[],
  days: number,
  today = new Date(),
): { day: string; row?: FeatureStatsRow }[] {
  const byDay = new Map(rows.map((row) => [row.key, row]));
  return Array.from({ length: days }, (_, index) => {
    const day = new Date(today.getTime() - (days - 1 - index) * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    return { day, row: byDay.get(day) };
  });
}

const DAY_NAME = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
export const dayName = (day: string): string => DAY_NAME.format(new Date(`${day}T00:00:00Z`));
