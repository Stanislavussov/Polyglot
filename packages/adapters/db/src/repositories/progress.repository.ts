import type { ActivityEvent, ProgressRepository } from "@polyglot/core";
import { and, eq, gte, inArray, lt } from "drizzle-orm";
import { getDb } from "../connection.js";
import { momentumEvents } from "../schema.js";

const LEARNING_KINDS = ["review", "save", "mature", "lesson"] as const;

export const progressRepository: ProgressRepository = {
  async listActivityEvents(userId: number, from: Date, to: Date): Promise<ActivityEvent[]> {
    const db = getDb();
    return db
      .select({ kind: momentumEvents.kind, occurredAt: momentumEvents.occurredAt })
      .from(momentumEvents)
      .where(
        and(
          eq(momentumEvents.userId, userId),
          inArray(momentumEvents.kind, [...LEARNING_KINDS]),
          gte(momentumEvents.occurredAt, from),
          lt(momentumEvents.occurredAt, to),
        ),
      );
  },

  async claimMilestones(userId: number, milestones: ReadonlyArray<number>, at: Date): Promise<number[]> {
    const db = getDb();
    if (milestones.length > 0) {
      await db
        .insert(momentumEvents)
        .values(
          milestones.map((milestone) => ({
            userId,
            kind: "milestone" as const,
            weight: 0,
            occurredAt: at,
            dedupeKey: `milestone:${milestone}`,
          })),
        )
        .onConflictDoNothing({ target: [momentumEvents.userId, momentumEvents.dedupeKey] });
    }
    const rows = await db
      .select({ dedupeKey: momentumEvents.dedupeKey })
      .from(momentumEvents)
      .where(and(eq(momentumEvents.userId, userId), eq(momentumEvents.kind, "milestone")));
    return rows.map((row) => Number(row.dedupeKey.split(":")[1])).filter(Number.isFinite);
  },
};
