import type { WebLoginRepository } from "@polyglot/core";
import { and, eq, gt, lt } from "drizzle-orm";
import { getDb } from "../connection.js";
import { webLoginApprovals } from "../schema.js";

export const webLoginRepository: WebLoginRepository = {
  async approve(challenge: string, userId: number, expiresAt: Date): Promise<void> {
    const db = getDb();
    // Rows live for minutes; clearing the abandoned ones here spares a job of its own.
    await db.delete(webLoginApprovals).where(lt(webLoginApprovals.expiresAt, new Date()));
    await db.insert(webLoginApprovals).values({ challenge, userId, expiresAt }).onConflictDoNothing();
  },

  async claim(challenge: string): Promise<number | null> {
    const rows = await getDb()
      .delete(webLoginApprovals)
      .where(and(eq(webLoginApprovals.challenge, challenge), gt(webLoginApprovals.expiresAt, new Date())))
      .returning({ userId: webLoginApprovals.userId });
    return rows[0]?.userId ?? null;
  },
};
