import type {
  ConversationListItem,
  ConversationRepository,
  ConversationSession,
  ConversationTurn,
} from "@polyglot/core";
import { and, asc, count, desc, eq, gt, gte, inArray, isNull, sql } from "drizzle-orm";
import { getDb } from "../connection.js";
import { conversationSessions, conversationTurns, learningMistakes } from "../schema.js";

type SessionRow = typeof conversationSessions.$inferSelect;
type TurnRow = typeof conversationTurns.$inferSelect;

function toSession(row: SessionRow): ConversationSession {
  return {
    id: row.id,
    userId: row.userId,
    kind: row.kind,
    source: row.source,
    lang: row.lang,
    topic: row.topic,
    tone: row.tone,
    voice: row.voice,
    status: row.status,
    speechSec: row.speechSeconds,
    review: row.review ?? null,
    startedAt: row.startedAt,
    endedAt: row.endedAt,
    lastActivityAt: row.lastActivityAt,
  };
}

function toTurn(row: TurnRow): ConversationTurn {
  return {
    id: row.id,
    sessionId: row.sessionId,
    role: row.role,
    text: row.text,
    offsetMs: row.offsetMs,
    durationMs: row.durationMs,
    createdAt: row.createdAt,
  };
}

export const conversationRepository: ConversationRepository = {
  async createSession(input) {
    const [row] = await getDb()
      .insert(conversationSessions)
      .values({
        userId: input.userId,
        kind: input.kind ?? "talk",
        source: input.source ?? null,
        lang: input.lang,
        topic: input.topic,
        tone: input.tone,
        voice: input.voice,
      })
      .returning();
    if (!row) throw new Error("conversation session insert returned no row");
    return toSession(row);
  },

  async getSession(id, userId) {
    const rows = await getDb()
      .select()
      .from(conversationSessions)
      .where(and(eq(conversationSessions.id, id), eq(conversationSessions.userId, userId)))
      .limit(1);
    return rows[0] ? toSession(rows[0]) : null;
  },

  async getTurns(sessionId) {
    const rows = await getDb()
      .select()
      .from(conversationTurns)
      .where(eq(conversationTurns.sessionId, sessionId))
      .orderBy(asc(conversationTurns.id));
    return rows.map(toTurn);
  },

  async appendTurn(input) {
    const db = getDb();
    const [row] = await db
      .insert(conversationTurns)
      .values({
        sessionId: input.sessionId,
        role: input.role,
        text: input.text,
        offsetMs: input.offsetMs ?? null,
        durationMs: input.durationMs ?? null,
      })
      .returning();
    if (!row) throw new Error("conversation turn insert returned no row");
    await db
      .update(conversationSessions)
      .set({ lastActivityAt: new Date() })
      .where(eq(conversationSessions.id, input.sessionId));
    return toTurn(row);
  },

  async updateTurnText(turnId, text) {
    await getDb().update(conversationTurns).set({ text }).where(eq(conversationTurns.id, turnId));
  },

  async updateTurnRole(turnId, role) {
    await getDb().update(conversationTurns).set({ role }).where(eq(conversationTurns.id, turnId));
  },

  async deleteTurn(turnId) {
    await getDb().delete(conversationTurns).where(eq(conversationTurns.id, turnId));
  },

  async addSpeech(sessionId, seconds) {
    await getDb()
      .update(conversationSessions)
      .set({
        speechSeconds: sql`${conversationSessions.speechSeconds} + ${seconds}`,
        lastActivityAt: new Date(),
      })
      .where(eq(conversationSessions.id, sessionId));
  },

  async finish(sessionId, input) {
    await getDb()
      .update(conversationSessions)
      .set({
        status: input.status,
        review: input.review,
        endedAt: sql`coalesce(${conversationSessions.endedAt}, now())`,
      })
      .where(eq(conversationSessions.id, sessionId));
  },

  async list(userId, limit, kind): Promise<ConversationListItem[]> {
    const db = getDb();
    const turnCounts = db
      .select({ sessionId: conversationTurns.sessionId, n: count().as("turn_n") })
      .from(conversationTurns)
      .groupBy(conversationTurns.sessionId)
      .as("tc");
    const mistakeCounts = db
      .select({ sessionId: learningMistakes.sessionId, n: count().as("mistake_n") })
      .from(learningMistakes)
      .where(eq(learningMistakes.userId, userId))
      .groupBy(learningMistakes.sessionId)
      .as("mc");
    const rows = await db
      .select({
        id: conversationSessions.id,
        lang: conversationSessions.lang,
        topic: conversationSessions.topic,
        status: conversationSessions.status,
        speechSec: conversationSessions.speechSeconds,
        startedAt: conversationSessions.startedAt,
        lastActivityAt: conversationSessions.lastActivityAt,
        turnCount: sql<number>`coalesce(${turnCounts.n}, 0)::int`,
        mistakeCount: sql<number>`coalesce(${mistakeCounts.n}, 0)::int`,
      })
      .from(conversationSessions)
      .leftJoin(turnCounts, eq(turnCounts.sessionId, conversationSessions.id))
      .leftJoin(mistakeCounts, eq(mistakeCounts.sessionId, conversationSessions.id))
      .where(and(eq(conversationSessions.userId, userId), eq(conversationSessions.kind, kind)))
      .orderBy(desc(conversationSessions.startedAt))
      .limit(limit);
    return rows;
  },

  async speechSecondsSince(userId, since, kind) {
    const [row] = await getDb()
      .select({ total: sql<number>`coalesce(sum(${conversationSessions.speechSeconds}), 0)::float8` })
      .from(conversationSessions)
      .where(
        and(
          eq(conversationSessions.userId, userId),
          eq(conversationSessions.kind, kind),
          gte(conversationSessions.startedAt, since),
        ),
      );
    return Number(row?.total ?? 0);
  },

  async lessonsRecordedSince(userId, since) {
    const [row] = await getDb()
      .select({ n: count() })
      .from(conversationSessions)
      .where(
        and(
          eq(conversationSessions.userId, userId),
          eq(conversationSessions.kind, "lesson"),
          gte(conversationSessions.startedAt, since),
          gt(conversationSessions.speechSeconds, 0),
        ),
      );
    return Number(row?.n ?? 0);
  },

  async claimUnsentReviews({ endedAfter, limit }) {
    const db = getDb();
    const pending = db
      .select({ id: conversationSessions.id })
      .from(conversationSessions)
      .where(
        and(
          eq(conversationSessions.status, "reviewed"),
          // The Telegram message speaks of a talk with the tutor and links to it; lessons stay on the web.
          eq(conversationSessions.kind, "talk"),
          isNull(conversationSessions.reviewSentAt),
          gte(conversationSessions.endedAt, endedAfter),
        ),
      )
      .orderBy(asc(conversationSessions.endedAt))
      .limit(limit)
      .for("update", { skipLocked: true });
    const rows = await db
      .update(conversationSessions)
      .set({ reviewSentAt: new Date() })
      .where(inArray(conversationSessions.id, pending))
      .returning();
    return rows.map(toSession);
  },
};
