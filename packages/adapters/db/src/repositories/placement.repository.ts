import type { PlacementRepository } from "@polyglot/core";
import { asc, desc, eq } from "drizzle-orm";
import { getDb } from "../connection.js";
import { placementResults } from "../schema.js";

export const placementRepository: PlacementRepository = {
  async add({ from, to, ...result }) {
    await getDb()
      .insert(placementResults)
      .values({ ...result, fromLevel: from, toLevel: to });
  },

  async latest(userId) {
    const rows = await getDb()
      .selectDistinctOn([placementResults.lang])
      .from(placementResults)
      .where(eq(placementResults.userId, userId))
      .orderBy(asc(placementResults.lang), desc(placementResults.createdAt), desc(placementResults.id));
    return rows.map(({ fromLevel, toLevel, createdAt, lang, answers, missed }) => ({
      userId,
      lang,
      from: fromLevel,
      to: toLevel,
      answers,
      missed,
      takenAt: createdAt,
    }));
  },
};
