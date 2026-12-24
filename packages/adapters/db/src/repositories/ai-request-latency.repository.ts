import type { AIRequestLog } from "@polyglot/core";
import { desc, gte, sql } from "drizzle-orm";
import { getDb } from "../connection.js";
import { aiRequestLatencies } from "../schema.js";

export interface AIRequestLatencySummary {
  modelId: string;
  requestCount: number;
  averageDurationMs: number;
  maxDurationMs: number;
  successRate: number;
  averageInputTokens: number;
  averageOutputTokens: number;
}

export const aiRequestLatencyRepository = {
  /** The metric sink of the AI adapter, wired as it is by every app that calls AI. */
  async record(log: AIRequestLog): Promise<void> {
    await getDb().insert(aiRequestLatencies).values({
      modelId: log.model,
      requestKind: log.requestKind,
      durationMs: log.duration_ms,
      inputTokens: log.tokens.input,
      outputTokens: log.tokens.output,
      costUsd: log.cost_usd,
      success: log.success,
      userId: log.userId,
      error: log.error,
      feature: log.feature,
      channel: log.channel,
      plan: log.plan,
    });
  },

  async getModelLatencySummary(days = 7, limit = 12): Promise<AIRequestLatencySummary[]> {
    const db = getDb();
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const rows = await db
      .select({
        modelId: aiRequestLatencies.modelId,
        requestCount: sql<number>`count(*)::int`,
        averageDurationMs: sql<number>`round(avg(${aiRequestLatencies.durationMs}))::int`,
        maxDurationMs: sql<number>`max(${aiRequestLatencies.durationMs})::int`,
        successRate: sql<number>`coalesce(avg(case when ${aiRequestLatencies.success} then 1.0 else 0.0 end), 0)`,
        averageInputTokens: sql<number>`round(avg(${aiRequestLatencies.inputTokens}))::int`,
        averageOutputTokens: sql<number>`round(avg(${aiRequestLatencies.outputTokens}))::int`,
      })
      .from(aiRequestLatencies)
      .where(gte(aiRequestLatencies.createdAt, since))
      .groupBy(aiRequestLatencies.modelId)
      .orderBy(desc(sql`count(*)`))
      .limit(limit);

    return rows.map((row) => ({
      modelId: row.modelId,
      requestCount: row.requestCount,
      averageDurationMs: row.averageDurationMs,
      maxDurationMs: row.maxDurationMs,
      successRate: Number(row.successRate),
      averageInputTokens: row.averageInputTokens,
      averageOutputTokens: row.averageOutputTokens,
    }));
  },
};
