/**
 * One-off backfill for `rate_limit_plans.ai_credits_per_day` (Task 91).
 *
 * The daily AI credit budget used to be read off `translation_limit`; the column
 * that split it out arrived with a `-1` "never configured" default because NULL
 * already means unmetered. This copies each never-configured plan's
 * `translation_limit` in — exactly the budget the plan had before the split — and
 * leaves anything an admin has saved (a number or an explicit NULL) alone.
 *
 * Driven by `apps/bot/src/backfill-ai-credit-limits.cli.ts` from `deploy.yml`.
 * Remove this module, the CLI and its deploy step once dev and production have each
 * run a deploy carrying them; then drop the column's `-1` default in a later
 * migration.
 */
import { eq, sql } from "drizzle-orm";
import { getDb } from "../connection.js";
import { rateLimitPlans } from "../schema.js";

/** The ADD COLUMN default — "this plan has never had its own daily credit budget". */
export const AI_CREDITS_UNSET = -1;

export interface AiCreditLimitBackfill {
  plan: string;
  aiCreditsPerDay: number | null;
}

/**
 * One statement, so an admin save cannot land between reading a row and writing
 * it; the `= -1` predicate stops matching once a row is written, so a second run
 * writes nothing.
 */
export async function backfillAiCreditLimits(): Promise<AiCreditLimitBackfill[]> {
  return getDb()
    .update(rateLimitPlans)
    .set({ aiCreditsPerDay: sql`${rateLimitPlans.translationLimit}` })
    .where(eq(rateLimitPlans.aiCreditsPerDay, AI_CREDITS_UNSET))
    .returning({ plan: rateLimitPlans.name, aiCreditsPerDay: rateLimitPlans.aiCreditsPerDay });
}
