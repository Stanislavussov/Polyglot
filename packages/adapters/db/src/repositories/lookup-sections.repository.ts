import type { LookupSectionsRepository, StoredLookupSection } from "@polyglot/core";
import { eq } from "drizzle-orm";
import { getDb } from "../connection.js";
import { userLookupSections } from "../schema.js";

export const lookupSectionsRepository: LookupSectionsRepository = {
  async get(userId: number): Promise<StoredLookupSection[] | null> {
    const rows = await getDb().select().from(userLookupSections).where(eq(userLookupSections.userId, userId)).limit(1);
    return rows[0]?.sections ?? null;
  },

  async save(userId: number, sections: readonly StoredLookupSection[]): Promise<void> {
    const values = { sections: [...sections], updatedAt: new Date() };
    await getDb()
      .insert(userLookupSections)
      .values({ userId, ...values })
      .onConflictDoUpdate({ target: userLookupSections.userId, set: values });
  },
};
