import type { QuickDetail, QuickDetailKey, QuickDetailRepository } from "@polyglot/core";
import { and, eq } from "drizzle-orm";
import { getDb } from "../connection.js";
import { quickDetails } from "../schema.js";

export const quickDetailRepository: QuickDetailRepository = {
  async find(key: QuickDetailKey): Promise<QuickDetail | null> {
    const rows = await getDb()
      .select({ lines: quickDetails.lines, article: quickDetails.article })
      .from(quickDetails)
      .where(
        and(
          eq(quickDetails.text, key.text),
          eq(quickDetails.sourceLang, key.sourceLang),
          eq(quickDetails.section, key.section),
          eq(quickDetails.lang, key.lang),
          eq(quickDetails.contextKey, key.contextKey),
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  },

  async save(key: QuickDetailKey, detail: QuickDetail): Promise<void> {
    await getDb()
      .insert(quickDetails)
      .values({ ...key, ...detail })
      .onConflictDoNothing();
  },
};
