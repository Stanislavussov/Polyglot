import type { PlacementRepository, PlacementResult } from "@polyglot/core";
import { asc, desc, eq } from "drizzle-orm";
import { getDb } from "../connection.js";
import { placementResults } from "../schema.js";

const toResult = ({
  fromLevel,
  toLevel,
  createdAt,
  userId,
  lang,
  answers,
  missed,
}: typeof placementResults.$inferSelect): PlacementResult => ({
  userId,
  lang,
  from: fromLevel,
  to: toLevel,
  answers,
  missed,
  takenAt: createdAt,
});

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
    return rows.map(toResult);
  },

  async all(userId) {
    const rows = await getDb()
      .select()
      .from(placementResults)
      .where(eq(placementResults.userId, userId))
      .orderBy(asc(placementResults.createdAt), asc(placementResults.id));
    return rows.map(toResult);
  },
};
