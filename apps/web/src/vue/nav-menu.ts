import {
  BookOpen,
  FlagTriangleRight,
  Gamepad2,
  Gem,
  GraduationCap,
  Languages,
  Settings,
  Smile,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-vue-next";
import type { Component } from "vue";
import type { Hue } from "../lib/hues";
import { isGamesPage, isLearnPage } from "../lib/learn-modes";
import type { PageName } from "../lib/types";

interface MenuItem {
  page: PageName;
  href: string;
  /** Message key. */
  label: string;
  icon: Component;
  hue: Hue;
}

interface MenuGroup {
  key: "study" | "you" | "account";
  /** Message key of the heading. */
  label: string;
  items: readonly MenuItem[];
}

// Everything a learner may want to find has a line of its own here: what waited behind the avatar went unnoticed (owner,
// 2026-12-24). The button at the foot keeps only the rare things.
const GROUPS: readonly MenuGroup[] = [
  {
    key: "study",
    label: "web.nav.group.study",
    items: [
      { page: "translate", href: "/translate/", label: "web.nav.translate", icon: Languages, hue: "blue" },
      { page: "dictionary", href: "/dictionary/", label: "web.nav.dictionary", icon: BookOpen, hue: "yellow" },
      { page: "review", href: "/review/", label: "web.nav.review", icon: GraduationCap, hue: "green" },
      { page: "games", href: "/learn/games/", label: "web.learn.hub.group.play", icon: Gamepad2, hue: "red" },
      { page: "learn", href: "/learn/", label: "web.nav.learn", icon: Sparkles, hue: "violet" },
    ],
  },
  {
    key: "you",
    label: "web.nav.group.you",
    items: [
      { page: "monster", href: "/monster/", label: "web.monster.title", icon: Smile, hue: "violet" },
      { page: "friends", href: "/friends/", label: "web.friends.title", icon: Users, hue: "green" },
      { page: "path", href: "/path/", label: "web.learn.hub.path.title", icon: FlagTriangleRight, hue: "yellow" },
      { page: "progress", href: "/progress/", label: "web.nav.progress", icon: TrendingUp, hue: "red" },
    ],
  },
  {
    key: "account",
    label: "web.nav.group.account",
    items: [
      { page: "settings", href: "/settings/", label: "web.nav.settings", icon: Settings, hue: "blue" },
      { page: "plan", href: "/plan/", label: "web.nav.plan", icon: Gem, hue: "yellow" },
    ],
  },
];

/** Parts one group of the menu from the one above. Shared with the loading page, so the menu does not move when it arrives. */
export const MENU_GROUP_DIVIDER =
  "mt-4 border-t border-line pt-4 [@media(max-height:850px)]:mt-3 [@media(max-height:850px)]:pt-3";

/**
 * The Path and Progress are one page (owner, 2026-12-25), so one line leads to it: the Path for whoever studies by it, Progress
 * for the others. What is off leaves the menu: it only opened a page saying "not available".
 */
export function menuGroups(open: { progress: boolean; path: boolean; pathLabel?: string }): readonly MenuGroup[] {
  return GROUPS.map((group) => ({
    ...group,
    items: group.items
      .filter(({ page }) => (page === "path" ? open.path : page !== "progress" || (open.progress && !open.path)))
      .map((item) => (item.page === "path" && open.pathLabel ? { ...item, label: open.pathLabel } : item)),
  }));
}

/** Pages without an item of their own light the one they are reached from. */
export function isInMenuItem(item: PageName, page: PageName): boolean {
  if (item === page) return true;
  if (item === "games") return isGamesPage(page);
  if (item === "learn") return isLearnPage(page) && !isGamesPage(page);
  if (item === "dictionary") return page === "ask";
  if (item === "path") return page === "progress" || page === "pathHistory";
  if (item === "progress") return page === "path" || page === "pathHistory";
  return item === "friends" && (page === "friend" || page === "words");
}
