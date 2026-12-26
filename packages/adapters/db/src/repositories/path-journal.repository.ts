import type { PathJournalRepository } from "@polyglot/core";
import { and, asc, eq, gte, lt } from "drizzle-orm";
import { getDb } from "../connection.js";
import { pathJournal } from "../schema.js";

export const pathJournalRepository: PathJournalRepository = {
  async add(userId, lang, deed) {
    await getDb().insert(pathJournal).values({ userId, lang, deed });
  },

  async between(userId, from, to) {
    const { lang, at, deed } = pathJournal;
    return getDb()
      .select({ lang, at, deed })
      .from(pathJournal)
      .where(and(eq(pathJournal.userId, userId), gte(at, from), lt(at, to)))
      .orderBy(asc(at), asc(pathJournal.id));
  },
};
