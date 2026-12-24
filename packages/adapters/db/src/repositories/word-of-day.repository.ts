import type { DailyWord, DailyWordRow, WordOfDayRepository } from "@polyglot/core";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "../connection.js";
import { dailyWords } from "../schema.js";

export const wordOfDayRepository: WordOfDayRepository = {
  async findByTurn(level: string, position: number): Promise<DailyWord | null> {
    const rows = await getDb()
      .select()
      .from(dailyWords)
      .where(and(eq(dailyWords.level, level), eq(dailyWords.position, position)))
      .limit(1);
    return rows[0] ?? null;
  },

  async findById(id: number): Promise<DailyWord | null> {
    const rows = await getDb().select().from(dailyWords).where(eq(dailyWords.id, id)).limit(1);
    return rows[0] ?? null;
  },

  async putAll(rows: readonly DailyWordRow[]): Promise<number> {
    const written = await getDb()
      .insert(dailyWords)
      .values([...rows])
      .onConflictDoUpdate({
        target: [dailyWords.level, dailyWords.position],
        set: { texts: sql`excluded.texts` },
        setWhere: sql`${dailyWords.texts} is distinct from excluded.texts`,
      })
      .returning({ id: dailyWords.id });
    return written.length;
  },
};
