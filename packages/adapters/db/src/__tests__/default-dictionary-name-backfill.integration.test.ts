/**
 * Main-dictionary name backfill — real-DB integration tests. It rides every deploy
 * until it is removed, so what matters is what it renames, what it must leave alone
 * (a name the learner chose, a name that would collide), and that a second run
 * writes nothing.
 */
import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { getDb } from "../connection.js";
import { runDefaultDictionaryNameBackfill } from "../default-dictionary-name-backfill.js";
import { userRepository } from "../repositories/user.repository.js";
import { userLanguageSettings, vocabularyDictionaries } from "../schema.js";
import { uniqueTelegramId } from "../test-helpers/integration/id-factory.js";

const BEFORE_RENAME = new Date("2026-06-01T10:00:00.000Z");
const AFTER_RENAME = new Date("2026-12-20T10:00:00.000Z");

async function learner(nativeLang: string): Promise<number> {
  const user = await userRepository.create({ telegramId: uniqueTelegramId(), username: "dictionary-name-backfill" });
  await getDb().insert(userLanguageSettings).values({ userId: user.id, interfaceLang: "en", nativeLang });
  return user.id;
}

/** A main dictionary as the old code left it, optionally touched later. */
async function legacyDefault(userId: number, touchedAt?: Date): Promise<void> {
  await getDb()
    .insert(vocabularyDictionaries)
    .values({
      userId,
      name: "My Words",
      isDefault: true,
      createdAt: BEFORE_RENAME,
      updatedAt: touchedAt ?? BEFORE_RENAME,
    });
}

async function defaultName(userId: number): Promise<string | undefined> {
  const [row] = await getDb()
    .select({ name: vocabularyDictionaries.name })
    .from(vocabularyDictionaries)
    .where(and(eq(vocabularyDictionaries.userId, userId), eq(vocabularyDictionaries.isDefault, true)));
  return row?.name;
}

describe("runDefaultDictionaryNameBackfill", () => {
  it("names an untouched main dictionary in the native language, once", async () => {
    const ru = await learner("ru");
    const cs = await learner("cs");
    await legacyDefault(ru);
    // An icon set before rename existed says nothing about the name.
    await legacyDefault(cs, new Date("2026-09-01T10:00:00.000Z"));

    const first = await runDefaultDictionaryNameBackfill({ userIds: [ru, cs] });
    const second = await runDefaultDictionaryNameBackfill({ userIds: [ru, cs] });

    expect(first).toEqual({ renamed: 2 });
    expect(second).toEqual({ renamed: 0 });
    expect(await defaultName(ru)).toBe("Мои слова");
    expect(await defaultName(cs)).toBe("Moje slova");
  });

  it("leaves English speakers, unknown native languages and custom dictionaries alone", async () => {
    const en = await learner("en");
    const ja = await learner("ja");
    const ru = await learner("ru");
    await legacyDefault(en);
    await legacyDefault(ja);
    await getDb()
      .insert(vocabularyDictionaries)
      .values([
        { userId: ru, name: "Čeština", isDefault: true },
        { userId: ru, name: "My Words", isDefault: false },
      ]);

    expect(await runDefaultDictionaryNameBackfill({ userIds: [en, ja, ru] })).toEqual({ renamed: 0 });
    expect(await defaultName(en)).toBe("My Words");
    expect(await defaultName(ja)).toBe("My Words");
    expect(await defaultName(ru)).toBe("Čeština");
  });

  it("keeps a name the learner chose after renaming shipped, and never collides", async () => {
    const chose = await learner("ru");
    const taken = await learner("ru");
    // Renamed it away and back to "My Words" on purpose.
    await legacyDefault(chose, AFTER_RENAME);
    await legacyDefault(taken);
    await getDb().insert(vocabularyDictionaries).values({ userId: taken, name: "мои слова", isDefault: false });

    expect(await runDefaultDictionaryNameBackfill({ userIds: [chose, taken] })).toEqual({ renamed: 0 });
    expect(await defaultName(chose)).toBe("My Words");
    expect(await defaultName(taken)).toBe("My Words");
  });
});
