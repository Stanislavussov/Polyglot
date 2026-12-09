/**
 * Give every plan that predates the daily AI credit column the budget it had before
 * (its monthly translation number), on the database this deploy is pointed at.
 * Runs unattended from `deploy.yml` right after the migrate + seed steps, before
 * the new containers start.
 *
 * Safe to run on every deploy: it only rewrites rows still holding the `-1`
 * sentinel and never touches a value an admin saved. Delete this file, its deploy
 * step and `ai-credit-limit-backfill.ts` once both environments have run it.
 */
import { backfillAiCreditLimits, closeDb } from "@polyglot/adapter-db";
import { logger } from "@polyglot/core";

backfillAiCreditLimits()
  .then((filled) => {
    logger.info(
      { filled },
      filled.length === 0 ? "AI credit limit backfill: nothing to fill" : "AI credit limit backfill complete",
    );
  })
  .catch((err) => {
    logger.error({ err }, "AI credit limit backfill failed");
    process.exitCode = 1;
  })
  .finally(closeDb);
