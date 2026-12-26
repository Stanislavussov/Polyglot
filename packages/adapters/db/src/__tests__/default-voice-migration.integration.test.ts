/**
 * Migration 0115: a pronunciation row saved in the admin panel takes the new default voice. Runs the shipped file, rolled
 * back, because the row is shared by the whole test database.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { FALLBACK_TTS, type TtsConfig } from "@polyglot/core";
import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { getDb } from "../connection.js";
import { systemSettings } from "../schema.js";

const MIGRATION_SQL = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "../../drizzle/0115_default_voice_gemini_lite.sql"),
  "utf8",
);

async function migrate(saved: TtsConfig | null): Promise<TtsConfig[]> {
  const rolledBack = new Error("intentional rollback");
  let values: TtsConfig[] = [];
  try {
    await getDb().transaction(async (tx) => {
      const ttsRow = eq(systemSettings.key, "tts");
      await tx.delete(systemSettings).where(ttsRow);
      // Through Drizzle, as the admin panel saves it: jsonb written another way could differ from the live row.
      if (saved) await tx.insert(systemSettings).values({ key: "tts", value: saved });
      await tx.execute(sql.raw(MIGRATION_SQL));
      const rows = await tx.select().from(systemSettings).where(ttsRow);
      values = rows.map((row) => row.value as TtsConfig);
      throw rolledBack;
    });
  } catch (err) {
    if (err !== rolledBack) throw err;
  }
  return values;
}

describe("migration 0115: default voice (integration)", () => {
  it("changes the model and the voice of a saved row, and nothing else in it", async () => {
    const saved = { enabled: false, modelId: "elevenlabs/eleven-v4", voice: "sarah", maxChars: 350 };

    expect(await migrate(saved)).toEqual([
      { enabled: false, modelId: FALLBACK_TTS.modelId, voice: FALLBACK_TTS.voice, maxChars: 350 },
    ]);
  });

  it("adds no row where none was saved, so the code default stays in charge", async () => {
    expect(await migrate(null)).toEqual([]);
  });
});
