import { readMonster, type SharedDictionaryRepository } from "@polyglot/core";
import { and, asc, count, eq, inArray, isNotNull, isNull, notExists, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "../connection.js";
import {
  sharedDictionaryAdditions as additions,
  learnerProfiles,
  sharedDictionaryPeople as people,
  sharedDictionaries,
  users,
  vocabularyDictionaries,
  vocabularyDictionaryEntries,
  vocabularyEntries,
  sharedDictionaryWordEntries as wordEntries,
  sharedDictionaryWords as words,
} from "../schema.js";

const person = (sharedId: number, userId: number) => and(eq(people.sharedId, sharedId), eq(people.userId, userId));

/** Two changes of one shared dictionary go one after another, so its limits hold. */
const lock = (tx: Pick<ReturnType<typeof getDb>, "select">, sharedId: number) =>
  tx
    .select({ id: sharedDictionaries.id })
    .from(sharedDictionaries)
    .where(eq(sharedDictionaries.id, sharedId))
    .for("update");

export const sharedDictionaryRepository: SharedDictionaryRepository = {
  async findByDictionary(dictionaryId) {
    const rows = await getDb()
      .select({ sharedId: people.sharedId })
      .from(people)
      .where(eq(people.dictionaryId, dictionaryId));
    return rows[0]?.sharedId ?? null;
  },

  async dictionariesOf(userId) {
    const rows = await getDb()
      .select({ id: people.dictionaryId, teamDays: sharedDictionaries.teamDays })
      .from(people)
      .innerJoin(sharedDictionaries, eq(sharedDictionaries.id, people.sharedId))
      .where(eq(people.userId, userId));
    return new Map(rows.flatMap(({ id, teamDays }) => (id === null ? [] : [[id, teamDays] as const])));
  },

  async inCommon(userId, otherId) {
    const other = alias(people, "other");
    return getDb()
      .select({
        id: vocabularyDictionaries.id,
        name: vocabularyDictionaries.name,
        icon: vocabularyDictionaries.icon,
        joined: sql<boolean>`${other.dictionaryId} is not null`,
      })
      .from(people)
      .innerJoin(other, and(eq(other.sharedId, people.sharedId), eq(other.userId, otherId)))
      .innerJoin(vocabularyDictionaries, eq(vocabularyDictionaries.id, people.dictionaryId))
      .where(eq(people.userId, userId))
      .orderBy(asc(vocabularyDictionaries.name));
  },

  async start(userId, dictionaryId) {
    return getDb().transaction(async (tx) => {
      // The dictionary's own row: two first invitations at once must not make two shared dictionaries.
      await tx
        .select({ id: vocabularyDictionaries.id })
        .from(vocabularyDictionaries)
        .where(eq(vocabularyDictionaries.id, dictionaryId))
        .for("update");
      const [known] = await tx
        .select({ sharedId: people.sharedId })
        .from(people)
        .where(eq(people.dictionaryId, dictionaryId));
      if (known) return known.sharedId;
      const [created] = await tx.insert(sharedDictionaries).values({}).returning({ id: sharedDictionaries.id });
      const sharedId = created!.id;
      await tx.insert(people).values({ sharedId, userId, dictionaryId, joinedAt: new Date() });
      return sharedId;
    });
  },

  async people(sharedId) {
    const rows = await getDb()
      .select({
        userId: people.userId,
        dictionaryId: people.dictionaryId,
        nickname: learnerProfiles.nickname,
        monster: learnerProfiles.monster,
      })
      .from(people)
      .innerJoin(users, and(eq(users.id, people.userId), eq(users.isActive, true)))
      .innerJoin(learnerProfiles, eq(learnerProfiles.userId, users.id))
      .where(eq(people.sharedId, sharedId))
      .orderBy(sql`${people.joinedAt} asc nulls last`, asc(people.createdAt), asc(people.userId));
    return rows.map((row) => ({ ...row, monster: readMonster(row.monster) }));
  },

  async invite(sharedId, userId, maxPeople) {
    return getDb().transaction(async (tx) => {
      await lock(tx, sharedId);
      const all = await tx.select({ userId: people.userId }).from(people).where(eq(people.sharedId, sharedId));
      if (all.some((one) => one.userId === userId)) return true;
      if (all.length >= maxPeople) return false;
      await tx.insert(people).values({ sharedId, userId });
      return true;
    });
  },

  async invitations(userId) {
    const invited = await getDb()
      .select({ sharedId: people.sharedId })
      .from(people)
      .where(and(eq(people.userId, userId), isNull(people.dictionaryId)))
      .orderBy(asc(people.createdAt));
    const invitations = await Promise.all(
      invited.map(async ({ sharedId }) => {
        const [admin] = await sharedDictionaryRepository.people(sharedId);
        // Everybody has left since: there is nothing to join.
        if (admin?.dictionaryId == null) return null;
        const [[dictionary], [size]] = await Promise.all([
          getDb()
            .select({ name: vocabularyDictionaries.name, icon: vocabularyDictionaries.icon })
            .from(vocabularyDictionaries)
            .where(eq(vocabularyDictionaries.id, admin.dictionaryId)),
          getDb().select({ value: count() }).from(words).where(eq(words.sharedId, sharedId)),
        ]);
        if (!dictionary) return null;
        const { nickname, monster } = admin;
        return { sharedId, ...dictionary, words: size?.value ?? 0, admin: { nickname, monster } };
      }),
    );
    return invitations.filter((invitation) => invitation !== null);
  },

  async join(sharedId, userId, dictionaryId) {
    const rows = await getDb()
      .update(people)
      .set({ dictionaryId, joinedAt: new Date() })
      .where(and(person(sharedId, userId), isNull(people.dictionaryId)))
      .returning({ userId: people.userId });
    return rows.length > 0;
  },

  async removePerson(sharedId, userId) {
    await getDb().transaction(async (tx) => {
      await tx.delete(people).where(person(sharedId, userId));
      // Invited again later, they get the whole list anew.
      await tx
        .delete(wordEntries)
        .where(
          and(
            eq(wordEntries.userId, userId),
            inArray(wordEntries.wordId, tx.select({ id: words.id }).from(words).where(eq(words.sharedId, sharedId))),
          ),
        );
    });
  },

  async unpublished(sharedId) {
    const db = getDb();
    const known = db
      .select({ one: sql`1` })
      .from(wordEntries)
      .innerJoin(words, eq(words.id, wordEntries.wordId))
      .where(and(eq(words.sharedId, sharedId), eq(wordEntries.entryId, vocabularyEntries.id)));
    return db
      .select({ userId: people.userId, entryId: vocabularyEntries.id })
      .from(people)
      .innerJoin(vocabularyDictionaryEntries, eq(vocabularyDictionaryEntries.dictionaryId, people.dictionaryId))
      .innerJoin(
        vocabularyEntries,
        and(eq(vocabularyEntries.id, vocabularyDictionaryEntries.entryId), eq(vocabularyEntries.isActive, true)),
      )
      .where(and(eq(people.sharedId, sharedId), notExists(known)))
      .orderBy(asc(vocabularyDictionaryEntries.createdAt), asc(vocabularyEntries.id));
  },

  async publish(sharedId, userId, entryId, word, { maxWords, day }) {
    return getDb().transaction(async (tx) => {
      await lock(tx, sharedId);
      const sameWord = and(
        eq(words.sharedId, sharedId),
        eq(words.sourceLang, word.sourceLang),
        eq(words.original, word.original),
      );
      let [row] = await tx.select({ id: words.id }).from(words).where(sameWord);
      let counted = false;
      if (!row) {
        const [size] = await tx.select({ value: count() }).from(words).where(eq(words.sharedId, sharedId));
        if ((size?.value ?? 0) >= maxWords) return "full";
        [row] = await tx
          .insert(words)
          .values({ sharedId, ...word })
          .returning({ id: words.id });
        const joined = await tx
          .select({ userId: people.userId })
          .from(people)
          .where(and(eq(people.sharedId, sharedId), isNotNull(people.dictionaryId)));
        // Alone in it, a learner shares with nobody yet: days start with the first friend.
        if (joined.length > 1) {
          const { original, sourceLang } = word;
          const made = await tx
            .insert(additions)
            .values({ sharedId, userId, original, sourceLang, day })
            .onConflictDoUpdate({
              target: [additions.sharedId, additions.sourceLang, additions.original],
              // Brought back by the one who added it, with Undo or later: it is their first day's word again.
              set: { removedAt: null },
              setWhere: eq(additions.userId, userId),
            })
            .returning({ id: additions.id });
          counted = made.length > 0;
        }
      }
      await tx.insert(wordEntries).values({ wordId: row!.id, userId, entryId }).onConflictDoNothing();
      return counted ? "counted" : "kept";
    });
  },

  async additions(of) {
    return getDb()
      .select({ userId: additions.userId, day: additions.day, removedAt: additions.removedAt })
      .from(additions)
      .where("userId" in of ? eq(additions.userId, of.userId) : eq(additions.sharedId, of.sharedId));
  },

  async reachTeamDays(sharedId, days) {
    const [row] = await getDb()
      .update(sharedDictionaries)
      .set({ teamDays: sql`greatest(${sharedDictionaries.teamDays}, ${days})` })
      .where(eq(sharedDictionaries.id, sharedId))
      .returning({ teamDays: sharedDictionaries.teamDays });
    return row?.teamDays ?? 0;
  },

  async undelivered(sharedId, userId) {
    const db = getDb();
    const received = db
      .select({ one: sql`1` })
      .from(wordEntries)
      .where(and(eq(wordEntries.wordId, words.id), eq(wordEntries.userId, userId)));
    return db
      .select({
        id: words.id,
        original: words.original,
        sourceLang: words.sourceLang,
        inputType: words.inputType,
        emoji: words.emoji,
        translations: words.translations,
      })
      .from(words)
      .where(and(eq(words.sharedId, sharedId), notExists(received)))
      .orderBy(asc(words.id));
  },

  async setTranslations(wordId, translations) {
    await getDb().update(words).set({ translations }).where(eq(words.id, wordId));
  },

  async deliver(wordId, userId, dictionaryId, entryId) {
    await getDb().transaction(async (tx) => {
      // Removed by the admin, or the person left, while the word was being translated.
      const [still] = await tx
        .select({ id: words.id })
        .from(words)
        .innerJoin(people, and(eq(people.sharedId, words.sharedId), eq(people.dictionaryId, dictionaryId)))
        .where(eq(words.id, wordId))
        .for("key share");
      if (!still) return;
      await tx.insert(wordEntries).values({ wordId, userId, entryId }).onConflictDoNothing();
      await tx.insert(vocabularyDictionaryEntries).values({ dictionaryId, entryId }).onConflictDoNothing();
    });
  },

  async removeWord(sharedId, userId, entryId) {
    await getDb().transaction(async (tx) => {
      const [word] = await tx
        .select({ id: words.id, original: words.original, sourceLang: words.sourceLang })
        .from(wordEntries)
        .innerJoin(words, and(eq(words.id, wordEntries.wordId), eq(words.sharedId, sharedId)))
        .where(and(eq(wordEntries.userId, userId), eq(wordEntries.entryId, entryId)))
        .for("update", { of: words });
      if (!word) return;
      const copies = await tx
        .select({ dictionaryId: people.dictionaryId, entryId: wordEntries.entryId })
        .from(wordEntries)
        .innerJoin(people, and(eq(people.userId, wordEntries.userId), eq(people.sharedId, sharedId)))
        .where(and(eq(wordEntries.wordId, word.id), isNotNull(people.dictionaryId)));
      await tx.delete(words).where(eq(words.id, word.id));
      await tx
        .update(additions)
        .set({ removedAt: new Date() })
        .where(
          and(
            eq(additions.sharedId, sharedId),
            eq(additions.sourceLang, word.sourceLang),
            eq(additions.original, word.original),
          ),
        );
      for (const copy of copies) {
        // Two words can mean the same in this member's language and share an entry: it stays while one of them does.
        const [other] = await tx
          .select({ id: words.id })
          .from(wordEntries)
          .innerJoin(words, and(eq(words.id, wordEntries.wordId), eq(words.sharedId, sharedId)))
          .where(eq(wordEntries.entryId, copy.entryId))
          .limit(1);
        if (other) continue;
        await tx
          .delete(vocabularyDictionaryEntries)
          .where(
            and(
              eq(vocabularyDictionaryEntries.dictionaryId, copy.dictionaryId!),
              eq(vocabularyDictionaryEntries.entryId, copy.entryId),
            ),
          );
      }
    });
  },
};
