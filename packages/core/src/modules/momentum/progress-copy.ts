/**
 * The goal ladder's copy, rendered once for every channel: the bot's /progress, the
 * web Progress tab say the same thing in the same words.
 */
import { t } from "../i18n/i18n.js";
import type { I18nKey, SupportedLang } from "../i18n/types.js";
import type { MomentumBand } from "./momentum.types.js";
import type { ProgressView } from "./progress.service.js";
import type { ProgressGoalType } from "./progress-goals.js";

const GOAL_KEY: Record<ProgressGoalType, Record<MomentumBand, I18nKey>> = {
  day: {
    resting: "progressGoalDayResting",
    warming: "progressGoalDayWarming",
    steady: "progressGoalDaySteady",
    strong: "progressGoalDayStrong",
  },
  week: {
    resting: "progressGoalWeekResting",
    warming: "progressGoalWeekWarming",
    steady: "progressGoalWeekSteady",
    strong: "progressGoalWeekStrong",
  },
};

export interface ProgressLadderCopy {
  /** Next milestone, today's cards. */
  lines: string[];
  /** The one band-specific next step; none once today and this week are done. */
  nearest: string | null;
}

export function renderProgressLadder(view: ProgressView, band: MomentumBand, lang: SupportedLang): ProgressLadderCopy {
  return {
    lines: [
      view.milestone
        ? t("progressGoalMilestone", lang, { target: view.milestone.target, remaining: view.milestone.remaining })
        : t("progressGoalMilestonesAll", lang),
      view.day.done
        ? t("progressGoalDayDone", lang)
        : t("progressGoalDayTodo", lang, { reviews: view.day.reviews, target: view.day.target }),
    ],
    nearest: view.goal
      ? t(GOAL_KEY[view.goal][band], lang, {
          days: view.week.days,
          target: view.goal === "week" ? view.week.target : view.day.target,
        })
      : null,
  };
}
