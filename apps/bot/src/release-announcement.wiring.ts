/**
 * Release-announcement worker.
 *
 * Nothing is announced on deploy: releases go out several times a day and a
 * reader must not get several messages a day. An editor picks the moment in the
 * admin panel, which has no bot token by design — it writes a job row, and this
 * worker, inside the one service that talks to Telegram, carries it out.
 */
import { isAudienceGroup, releaseAnnouncementJobRepository } from "@polyglot/adapter-db";
import type { AudienceGroup } from "@polyglot/core";
import { errorFields, logEvent, newTraceId, runWithTrace } from "@polyglot/core";
import { announceNotes, type TelegramMessenger } from "./release-announcement.js";

let draining = false;

async function runJob(messenger: TelegramMessenger, job: Awaited<ReturnType<typeof claimNext>>): Promise<void> {
  if (!job) return;

  await runWithTrace({ traceId: newTraceId(), source: "cron", jobName: "release_announcement" }, async () => {
    try {
      const result = await announceNotes(
        {
          notes: job.notes,
          audienceGroups: job.audienceGroups.filter((group): group is AudienceGroup => isAudienceGroup(group)),
          releaseId: `job:${job.id}`,
        },
        messenger,
      );
      await releaseAnnouncementJobRepository.finish(job.id, "sent", {
        attempted: result.attempted,
        delivered: result.delivered,
        failed: result.failed,
      });
      logEvent("release.announcement_sent", { jobId: job.id, ...result });
    } catch (err) {
      // The job is marked failed rather than left claimed: a row stuck in
      // `sending` would be invisible to the panel and to the next tick alike.
      await releaseAnnouncementJobRepository.finish(job.id, "failed", {
        error: err instanceof Error ? err.message : String(err),
      });
      logEvent("release.announcement_failed", { jobId: job.id, ...errorFields(err) }, "error");
    }
  });
}

const claimNext = () => releaseAnnouncementJobRepository.claimNext();

/**
 * Carry out every queued announcement, one at a time. Runs at start and whenever the scheduler wakes
 * the database, never on a timer: polling kept Neon awake and caused the outage of 2026-10-30.
 */
export async function runPendingAnnouncements(messenger: TelegramMessenger): Promise<void> {
  // A send can outlive the gap between two ticks; overlapping drains would claim and
  // deliver in parallel with no gain, so a slow run simply holds the next tick.
  if (draining) return;
  draining = true;
  try {
    for (;;) {
      const job = await claimNext();
      if (!job) return;
      await runJob(messenger, job);
    }
  } catch (err) {
    logEvent("release.announcement_poll_failed", errorFields(err), "error");
  } finally {
    draining = false;
  }
}
