import type { ProgressRepository } from "../../ports/progress.repository.js";
import type { VocabularyRepository } from "../../ports/vocabulary.repository.js";
import { localDayBounds, localDayKey, localMidnight } from "./momentum.math.js";
import { safeTimezone } from "./progress-goals.js";

/** Whole local days, today included. The journal behind them is pruned at 90 days, so no period may be longer. */
const PERIOD_DAYS = { day: 1, week: 7, month: 30 } as const;

export type AchievementPeriod = keyof typeof PERIOD_DAYS;

export interface Achievements {
  /** Words added to the dictionary, by hand or as a ready-made set. */
  added: number;
  reviews: number;
  /** Words that reached long-term memory. */
  matured: number;
}

export interface AchievementsDeps {
  userRepository: { getSettings(userId: number): Promise<{ timezone: string } | null> };
  progressRepository: Pick<ProgressRepository, "listActivityEvents">;
  vocabularyRepository: Pick<VocabularyRepository, "listAddedAt">;
}

/** What the learner did today, in the last week and in the last month, by their own calendar. */
export async function countAchievements(
  deps: AchievementsDeps,
  userId: number,
  now: Date,
): Promise<Record<AchievementPeriod, Achievements>> {
  const timezone = safeTimezone((await deps.userRepository.getSettings(userId))?.timezone);
  const [year = 0, month = 0, day = 0] = localDayKey(timezone, now).split("-").map(Number);
  const startOf = (period: AchievementPeriod) => localMidnight(timezone, year, month, day + 1 - PERIOD_DAYS[period]);

  const [events, added] = await Promise.all([
    deps.progressRepository.listActivityEvents(userId, startOf("month"), localDayBounds(timezone, now).end),
    deps.vocabularyRepository.listAddedAt(userId, startOf("month")),
  ]);
  const within = (period: AchievementPeriod): Achievements => {
    const start = startOf(period);
    const ofKind = (kind: string) => events.filter((event) => event.kind === kind && event.occurredAt >= start).length;
    return {
      added: added.filter((at) => at >= start).length,
      reviews: ofKind("review"),
      matured: ofKind("mature"),
    };
  };
  return { day: within("day"), week: within("week"), month: within("month") };
}
