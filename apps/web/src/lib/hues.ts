import type { PageName } from "./types";

// Google's brand hues at Material 3 tones (values in tokens.css): one per section, so the
// menu stops being a column of identical teal and the learner can tell sections apart.
export type Hue = "blue" | "yellow" | "green" | "violet" | "red";

const SECTION: Partial<Record<PageName, Hue>> = {
  translate: "blue",
  dictionary: "yellow",
  ask: "yellow",
  review: "green",
  learn: "violet",
  mentor: "violet",
  grammar: "violet",
  expressions: "violet",
  pick: "violet",
  videos: "violet",
  articles: "violet",
  snake: "violet",
  progress: "red",
};

export function sectionHue(page: PageName): Hue | null {
  return SECTION[page] ?? null;
}

// Whole class names, never built from parts: Tailwind only ships classes it finds spelled out.
export const HUE_ICON: Record<Hue, string> = {
  blue: "text-hue-blue",
  yellow: "text-hue-yellow",
  green: "text-hue-green",
  violet: "text-hue-violet",
  red: "text-hue-red",
};

export const HUE_SOFT: Record<Hue, string> = {
  blue: "bg-hue-blue-soft text-hue-blue",
  yellow: "bg-hue-yellow-soft text-hue-yellow",
  green: "bg-hue-green-soft text-hue-green",
  violet: "bg-hue-violet-soft text-hue-violet",
  red: "bg-hue-red-soft text-hue-red",
};

export const HUE_SOLID: Record<Hue, string> = {
  blue: "bg-hue-blue text-hue-fg",
  yellow: "bg-hue-yellow text-hue-fg",
  green: "bg-hue-green text-hue-fg",
  violet: "bg-hue-violet text-hue-fg",
  red: "bg-hue-red text-hue-fg",
};

// A soft wash from one corner of a tile: tells the Learn modes apart at a glance.
export const HUE_WASH: Record<Hue, string> = {
  blue: "from-hue-blue-soft",
  yellow: "from-hue-yellow-soft",
  green: "from-hue-green-soft",
  violet: "from-hue-violet-soft",
  red: "from-hue-red-soft",
};
