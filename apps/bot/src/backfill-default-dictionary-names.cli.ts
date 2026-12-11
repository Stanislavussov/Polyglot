/**
 * Name the main dictionaries still called "My Words" in their learner's native
 * language, on the database this deploy points at. Runs unattended from `deploy.yml`
 * after the migrate + seed steps; a renamed row no longer matches, so re-runs write
 * nothing. Delete this file, its deploy step and `default-dictionary-name-backfill.ts`
 * on 2027-03-01 or one week after the first master deploy that carried it, whichever
 * is later.
 */
import { closeDb, runDefaultDictionaryNameBackfill } from "@polyglot/adapter-db";
import { logger } from "@polyglot/core";

runDefaultDictionaryNameBackfill()
  .then((result) => {
    logger.info(result, "default dictionary names backfill complete");
  })
  .catch((err) => {
    logger.error({ err }, "default dictionary names backfill failed");
    process.exitCode = 1;
  })
  .finally(closeDb);
