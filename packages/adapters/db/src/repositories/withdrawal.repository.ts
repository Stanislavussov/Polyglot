import type { WithdrawalRepository } from "@polyglot/core";
import { and, asc, eq, isNull, lte } from "drizzle-orm";
import { getDb } from "../connection.js";
import { withdrawals } from "../schema.js";

export const withdrawalRepository: WithdrawalRepository = {
  async create(input) {
    const [row] = await getDb().insert(withdrawals).values(input).returning();
    return row!;
  },

  async findByPayment(paymentId) {
    const [row] = await getDb().select().from(withdrawals).where(eq(withdrawals.paymentId, paymentId)).limit(1);
    return row ?? null;
  },

  async findUnconfirmed(before) {
    return getDb()
      .select()
      .from(withdrawals)
      .where(and(isNull(withdrawals.confirmedAt), lte(withdrawals.createdAt, before)))
      .orderBy(asc(withdrawals.id));
  },

  async markConfirmed(id, at) {
    await getDb().update(withdrawals).set({ confirmedAt: at }).where(eq(withdrawals.id, id));
  },
};
