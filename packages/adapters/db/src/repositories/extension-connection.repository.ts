import type { ExtensionConnection, ExtensionConnectionRepository } from "@polyglot/core";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "../connection.js";
import { extensionConnections } from "../schema.js";

export const extensionConnectionRepository: ExtensionConnectionRepository = {
  async create(userId: number, browser: string): Promise<ExtensionConnection> {
    const [row] = await getDb().insert(extensionConnections).values({ userId, browser }).returning();
    return row!;
  },

  async findById(id: number): Promise<ExtensionConnection | null> {
    const rows = await getDb().select().from(extensionConnections).where(eq(extensionConnections.id, id)).limit(1);
    return rows[0] ?? null;
  },

  async listForUser(userId: number): Promise<ExtensionConnection[]> {
    return getDb()
      .select()
      .from(extensionConnections)
      .where(eq(extensionConnections.userId, userId))
      .orderBy(desc(extensionConnections.id));
  },

  async remove(id: number, userId: number): Promise<boolean> {
    const rows = await getDb()
      .delete(extensionConnections)
      .where(and(eq(extensionConnections.id, id), eq(extensionConnections.userId, userId)))
      .returning({ id: extensionConnections.id });
    return rows.length > 0;
  },

  async touch(id: number): Promise<void> {
    await getDb().update(extensionConnections).set({ lastUsedAt: new Date() }).where(eq(extensionConnections.id, id));
  },
};
