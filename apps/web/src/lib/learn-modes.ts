import type { FeatureState } from "@polyglot/core/paid-features";
import {
  AudioLines,
  Baby,
  BookOpenText,
  Candy,
  Laugh,
  ListChecks,
  MessageSquareQuote,
  MessagesSquare,
  MonitorPlay,
  MountainSnow,
  Newspaper,
  Presentation,
  Rabbit,
  RadioReceiver,
  Speech,
  SpellCheck2,
  Vault,
  WandSparkles,
  Worm,
} from "lucide-vue-next";
import type { Component } from "vue";
import type { Hue } from "./hues";
import type { LearnPageName } from "./types";

export type GamePage = "snake" | "feed" | "explain" | "run" | "slope" | "lock" | "radio";

export type ActivityPage = Exclude<LearnPageName, "learn" | "games" | GamePage>;

export interface LearnMode {
  page: GamePage | ActivityPage;
  href: string;
  icon: Component;
  hue: Hue;
  /** Shown only to those who learn English, the one language it has content in. */
  needs?: "english";
  /** In no menu for anyone, the admin included (owner, 2026-12-24). The page itself still opens by its address. */
  hidden?: boolean;
}

/** `access`: who may open what is set in the admin panel. "off" is not offered; "locked" stays, wears the gem and opens the plans. */
export interface LearnFeatures {
  english: boolean;
  access: (page: LearnMode["page"]) => FeatureState;
}

export interface ActivityGroup {
  key: "discover" | "practice" | "kids";
  modes: readonly LearnMode[];
}

// Games and activities are two places that never list each other's modes (owner, 2026-12-24). A new game is added to GAMES,
// a new activity to ACTIVITY_GROUPS, and nowhere else: the pages, the phone's sheet and the lit menu entry read these.
export const GAMES: readonly LearnMode[] = [
  // First by the owner's choice (2026-12-24).
  { page: "run", href: "/learn/run/", icon: Rabbit, hue: "red", needs: "english" },
  { page: "snake", href: "/learn/snake/", icon: Worm, hue: "green" },
  { page: "feed", href: "/learn/feed/", icon: Candy, hue: "blue" },
  { page: "explain", href: "/learn/explain/", icon: Speech, hue: "yellow" },
  { page: "slope", href: "/learn/slope/", icon: MountainSnow, hue: "violet", needs: "english" },
  // A safe, not a lock: a lock beside a name reads as "paid".
  { page: "lock", href: "/learn/lock/", icon: Vault, hue: "violet" },
  // Last while it is being tried out: nothing before it may move when it appears.
  { page: "radio", href: "/learn/radio/", icon: RadioReceiver, hue: "red", needs: "english" },
];

// Ways to collect words, then ways to train them. Flashcards are not here: Review has its own place in the menu.
export const ACTIVITY_GROUPS: readonly ActivityGroup[] = [
  {
    key: "discover",
    modes: [
      { page: "pick", href: "/learn/pick/", icon: WandSparkles, hue: "violet" },
      { page: "expressions", href: "/learn/expressions/", icon: MessageSquareQuote, hue: "yellow" },
      { page: "videos", href: "/learn/videos/", icon: MonitorPlay, hue: "red" },
      { page: "articles", href: "/learn/articles/", icon: Newspaper, hue: "blue" },
    ],
  },
  {
    key: "practice",
    modes: [
      { page: "rules", href: "/learn/rules/", icon: BookOpenText, hue: "violet" },
      { page: "talk", href: "/learn/talk/", icon: AudioLines, hue: "red", hidden: true },
      { page: "lesson", href: "/learn/lesson/", icon: Presentation, hue: "green" },
      { page: "grammar", href: "/learn/grammar/", icon: SpellCheck2, hue: "blue" },
      { page: "mentor", href: "/learn/mentor/", icon: MessagesSquare, hue: "violet" },
      { page: "mistakes", href: "/learn/mistakes/", icon: ListChecks, hue: "yellow" },
      // Last of its group: who learns English is known only once the settings are loaded, and nothing in sight may jump.
      { page: "memes", href: "/learn/memes/", icon: Laugh, hue: "green", needs: "english" },
    ],
  },
  // Last: most learners have no small child beside them.
  {
    key: "kids",
    modes: [{ page: "kids", href: "/learn/kids/", icon: Baby, hue: "yellow" }],
  },
];

const ACTIVITY_BY_PAGE = new Map(ACTIVITY_GROUPS.flatMap((group) => group.modes.map((mode) => [mode.page, mode])));

/** The activity a step of the Path is trained with. */
export function modeOf(page: ActivityPage): LearnMode {
  const mode = ACTIVITY_BY_PAGE.get(page);
  if (!mode) throw new Error(`No activity "${page}"`);
  return mode;
}

const GAMES_PAGES: ReadonlySet<string> = new Set(["games", ...GAMES.map((mode) => mode.page)]);
const LEARN_PAGES: ReadonlySet<string> = new Set([
  "learn",
  ...GAMES_PAGES,
  ...ACTIVITY_GROUPS.flatMap((group) => group.modes.map((mode) => mode.page)),
]);

/** Every page under /learn/, games included. */
export function isLearnPage(page: string): boolean {
  return LEARN_PAGES.has(page);
}

/** The games' own page and every game on it. */
export function isGamesPage(page: string): boolean {
  return GAMES_PAGES.has(page);
}

export function isGame(page: LearnMode["page"]): page is GamePage {
  return isGamesPage(page);
}

const offered = (modes: readonly LearnMode[], features: LearnFeatures): readonly LearnMode[] =>
  modes.filter((mode) => !mode.hidden && (!mode.needs || features[mode.needs]) && features.access(mode.page) !== "off");

export function games(features: LearnFeatures): readonly LearnMode[] {
  return offered(GAMES, features);
}

export function activityGroups(features: LearnFeatures): readonly ActivityGroup[] {
  return ACTIVITY_GROUPS.map((group) => ({ key: group.key, modes: offered(group.modes, features) })).filter(
    (group) => group.modes.length > 0,
  );
}
