import type { PasskeyRepository } from "@polyglot/core";
import { and, eq, gt, lt } from "drizzle-orm";
import { getDb } from "../connection.js";
import { passkeyChallenges, passkeys } from "../schema.js";

export const passkeyRepository: PasskeyRepository = {
  async saveChallenge(challenge, { handle, userId }, expiresAt) {
    const db = getDb();
    // Rows live for minutes; clearing the abandoned ones here spares a job of its own.
    await db.delete(passkeyChallenges).where(lt(passkeyChallenges.expiresAt, new Date()));
    await db.insert(passkeyChallenges).values({ challenge, handle, userId, expiresAt });
  },

  async takeChallenge(challenge) {
    const rows = await getDb()
      .delete(passkeyChallenges)
      .where(and(eq(passkeyChallenges.challenge, challenge), gt(passkeyChallenges.expiresAt, new Date())))
      .returning({ handle: passkeyChallenges.handle, userId: passkeyChallenges.userId });
    return rows[0] ?? null;
  },

  async find(credentialId) {
    const rows = await getDb()
      .select({
        id: passkeys.credentialId,
        publicKey: passkeys.publicKey,
        counter: passkeys.counter,
        userId: passkeys.userId,
      })
      .from(passkeys)
      .where(eq(passkeys.credentialId, credentialId));
    return rows[0] ?? null;
  },

  async listIds(userId) {
    const rows = await getDb().select({ id: passkeys.credentialId }).from(passkeys).where(eq(passkeys.userId, userId));
    return rows.map((row) => row.id);
  },

  async save(userId, { id, publicKey, counter }) {
    await getDb().insert(passkeys).values({ credentialId: id, userId, publicKey, counter });
  },

  async setCounter(credentialId, counter) {
    await getDb().update(passkeys).set({ counter }).where(eq(passkeys.credentialId, credentialId));
  },
};
