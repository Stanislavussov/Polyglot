import type { PaidFeatureId } from "@polyglot/core/paid-features";
import {
  AudioLines,
  Baby,
  Candy,
  ListChecks,
  MessageSquareQuote,
  MessagesSquare,
  MonitorPlay,
  MountainSnow,
  Newspaper,
  Presentation,
  Rabbit,
  Speech,
  SpellCheck2,
  WandSparkles,
  Worm,
} from "lucide-vue-next";
import type { Component } from "vue";
import type { Hue } from "./hues";
import type { LearnPageName, Me } from "./types";

export type GamePage = "snake" | "feed" | "explain" | "run" | "slope";

export type ActivityPage = Exclude<LearnPageName, "learn" | "games" | GamePage>;

export interface LearnMode {
  page: GamePage | ActivityPage;
  href: string;
  icon: Component;
  hue: Hue;
  /** Scallops of the icon's shape: a different outline per mode, so the sheet's tiles differ by more than colour. */
  lobes: number;
  /** Shown only to those who have it: lessons and mistakes to testers, the talk with the tutor to the admin, the phrase run
   *  and the slope to those who learn English, the one language they have content in. */
  needs?: keyof LearnFeatures;
  /** In no menu for anyone, the admin included (owner, 2026-12-24). The page itself still opens by its address. */
  hidden?: boolean;
  /** Sold with a plan: without it the entry stays, wears the gem and opens the plans. Videos have none here: Free can try one. */
  feature?: PaidFeatureId;
}

export type LearnFeatures = Pick<Me["features"], "talk" | "liveTalk"> & { english: boolean };

export interface LearnModeGroup {
  key: "play" | "discover" | "practice" | "kids";
  modes: readonly LearnMode[];
}

// The one list behind the Learn page, the phone's Learn sheet and the lit menu entry: a new game or mode is added here only.
// A game first, for a spare minute; then ways to collect words, ways to train them last. Flashcards are not here:
// Review has its own place in the menu.
export const LEARN_MODE_GROUPS: readonly LearnModeGroup[] = [
  {
    key: "play",
    modes: [
      // First by the owner's choice (2026-12-24).
      { page: "run", href: "/learn/run/", icon: Rabbit, hue: "red", lobes: 6, needs: "english" },
      { page: "snake", href: "/learn/snake/", icon: Worm, hue: "green", lobes: 8 },
      { page: "feed", href: "/learn/feed/", icon: Candy, hue: "blue", lobes: 10 },
      { page: "explain", href: "/learn/explain/", icon: Speech, hue: "yellow", lobes: 7 },
      { page: "slope", href: "/learn/slope/", icon: MountainSnow, hue: "violet", lobes: 9, needs: "english" },
    ],
  },
  {
    key: "discover",
    modes: [
      { page: "pick", href: "/learn/pick/", icon: WandSparkles, hue: "violet", lobes: 12 },
      { page: "expressions", href: "/learn/expressions/", icon: MessageSquareQuote, hue: "yellow", lobes: 6 },
      { page: "videos", href: "/learn/videos/", icon: MonitorPlay, hue: "red", lobes: 8 },
      { page: "articles", href: "/learn/articles/", icon: Newspaper, hue: "blue", lobes: 4 },
    ],
  },
  {
    key: "practice",
    modes: [
      { page: "talk", href: "/learn/talk/", icon: AudioLines, hue: "red", lobes: 9, needs: "liveTalk", hidden: true },
      { page: "lesson", href: "/learn/lesson/", icon: Presentation, hue: "green", lobes: 5, needs: "talk" },
      { page: "grammar", href: "/learn/grammar/", icon: SpellCheck2, hue: "blue", lobes: 7 },
      { page: "mentor", href: "/learn/mentor/", icon: MessagesSquare, hue: "violet", lobes: 10, feature: "mentor" },
      { page: "mistakes", href: "/learn/mistakes/", icon: ListChecks, hue: "yellow", lobes: 4, needs: "talk" },
    ],
  },
  // Last: most learners have no small child beside them. Free for everyone, for good (owner, 2026-12-24): no `needs` here.
  {
    key: "kids",
    modes: [{ page: "kids", href: "/learn/kids/", icon: Baby, hue: "yellow", lobes: 8 }],
  },
];

const LEARN_PAGES: ReadonlySet<string> = new Set([
  "learn",
  "games",
  ...LEARN_MODE_GROUPS.flatMap((group) => group.modes.map((mode) => mode.page)),
]);

export function isLearnPage(page: string): boolean {
  return LEARN_PAGES.has(page);
}

/** The games' own page and every game on it. */
export function isGamesPage(page: string): boolean {
  return (
    page === "games" ||
    LEARN_MODE_GROUPS.some((group) => group.key === "play" && group.modes.some((mode) => mode.page === page))
  );
}

export function isGame(page: LearnMode["page"]): page is GamePage {
  return isGamesPage(page);
}

export function learnModes(features: LearnFeatures): readonly LearnModeGroup[] {
  return LEARN_MODE_GROUPS.map((group) => ({
    key: group.key,
    modes: group.modes.filter((mode) => !mode.hidden && (!mode.needs || features[mode.needs])),
  })).filter((group) => group.modes.length > 0);
}
