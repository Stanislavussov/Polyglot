import {
  grammarTextsSchema,
  grammarTopicSchema,
  logger,
  STUDY_FORMAT,
  type StudyContentRepository,
  type StudyTopicRow,
} from "@polyglot/core";
import { and, asc, eq, inArray, isNull, like, sql } from "drizzle-orm";
import { getDb } from "../connection.js";
import { studyAnswerStats, studyItems, studyMarks, studyTexts } from "../schema.js";

const published = and(isNull(studyItems.retiredAt), eq(studyItems.format, STUDY_FORMAT));

export const studyContentRepository: StudyContentRepository = {
  async languages() {
    const rows = await getDb().selectDistinct({ lang: studyItems.lang }).from(studyItems).where(published);
    return rows.map(({ lang }) => lang);
  },

  async topics(lang, uiLang) {
    const db = getDb();
    const [items, texts] = await Promise.all([
      db
        .select({ id: studyItems.id, hash: studyItems.hash, body: studyItems.body })
        .from(studyItems)
        .where(and(published, eq(studyItems.lang, lang)))
        .orderBy(asc(studyItems.id)),
      db
        .select({ itemId: studyTexts.itemId, uiLang: studyTexts.uiLang, body: studyTexts.body })
        .from(studyTexts)
        .innerJoin(studyItems, eq(studyItems.id, studyTexts.itemId))
        .where(and(published, eq(studyItems.lang, lang), inArray(studyTexts.uiLang, [uiLang, "en"]))),
    ]);
    return items.flatMap(({ id, hash, body }): StudyTopicRow[] => {
      const topic = grammarTopicSchema.safeParse(body);
      if (!topic.success) {
        // One broken row must not take the whole track away.
        logger.error({ id, issue: topic.error.issues[0]?.message }, "A lesson in the database cannot be read");
        return [];
      }
      const own = texts.flatMap((row) => {
        const text = row.itemId === id ? grammarTextsSchema.safeParse(row.body) : null;
        return text?.success ? [[row.uiLang, text.data] as const] : [];
      });
      return [{ hash, topic: topic.data, texts: Object.fromEntries(own) }];
    });
  },

  async marks(lang) {
    const { ref, hash, mark, createdAt } = studyMarks;
    return getDb()
      .select({ ref, hash, mark, createdAt })
      .from(studyMarks)
      .where(like(studyMarks.ref, `${lang}.%`))
      .orderBy(asc(studyMarks.id));
  },

  async addMark(mark) {
    await getDb().insert(studyMarks).values(mark);
  },

  async countAnswers(answers) {
    // Sorted, so that two learners finishing the same lesson at once lock the rows in one order.
    const rows = [...answers].sort((a, b) => a.ref.localeCompare(b.ref) || a.answer.localeCompare(b.answer));
    if (rows.length === 0) return;
    await getDb()
      .insert(studyAnswerStats)
      .values(rows.map((row) => ({ ...row, count: 1 })))
      .onConflictDoUpdate({
        target: [studyAnswerStats.ref, studyAnswerStats.hash, studyAnswerStats.answer],
        set: { count: sql`${studyAnswerStats.count} + 1` },
      });
  },

  async answerCounts(ref, hash) {
    const { answer, count } = studyAnswerStats;
    return getDb()
      .select({ answer, count })
      .from(studyAnswerStats)
      .where(and(eq(studyAnswerStats.ref, ref), eq(studyAnswerStats.hash, hash)));
  },
};
