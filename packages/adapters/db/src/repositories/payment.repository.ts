import type { CreatePaymentInput, Payment, PaymentRepository } from "@polyglot/core";
import { and, asc, desc, eq, getTableColumns, gte, isNotNull, isNull, lte } from "drizzle-orm";
import { getDb } from "../connection.js";
import { payments, withdrawals } from "../schema.js";

export const paymentRepository: PaymentRepository = {
  async create(input: CreatePaymentInput): Promise<Payment> {
    const [row] = await getDb()
      .insert(payments)
      .values({
        ...input,
        subscriptionId: input.subscriptionId ?? null,
        monthlyAmountMinor: input.monthlyAmountMinor ?? null,
        paidAt: input.status === "paid" ? new Date() : null,
      })
      .returning();
    return row!;
  },

  async findByCharge(provider, chargeId) {
    const rows = await getDb()
      .select()
      .from(payments)
      .where(and(eq(payments.provider, provider), eq(payments.chargeId, chargeId)))
      .limit(1);
    return rows[0] ?? null;
  },

  async claimPaid(id, paidAt, email) {
    // The status guard in the WHERE makes the transition atomic: two concurrent
    // notifications both run this, exactly one gets a row back.
    const rows = await getDb()
      .update(payments)
      .set({ status: "paid", paidAt, ...(email && { email }) })
      .where(and(eq(payments.id, id), eq(payments.status, "pending")))
      .returning();
    return rows[0] ?? null;
  },

  async setChargeId(id, chargeId) {
    await getDb().update(payments).set({ chargeId }).where(eq(payments.id, id));
  },

  async markFailed(id) {
    await getDb()
      .update(payments)
      .set({ status: "failed" })
      .where(and(eq(payments.id, id), eq(payments.status, "pending")));
  },

  async attachSubscription(id, subscriptionId) {
    await getDb().update(payments).set({ subscriptionId }).where(eq(payments.id, id));
  },

  async findRenewals(subscriptionId, renewsFrom) {
    return getDb()
      .select()
      .from(payments)
      .where(and(eq(payments.subscriptionId, subscriptionId), eq(payments.renewsFrom, renewsFrom)))
      .orderBy(asc(payments.id));
  },

  async findLastPaidForSubscription(subscriptionId) {
    const rows = await getDb()
      .select()
      .from(payments)
      .where(and(eq(payments.subscriptionId, subscriptionId), eq(payments.status, "paid")))
      .orderBy(desc(payments.id))
      .limit(1);
    return rows[0] ?? null;
  },

  async findById(id) {
    const [row] = await getDb().select().from(payments).where(eq(payments.id, id)).limit(1);
    return row ?? null;
  },

  async findPaidByUser(userId, since) {
    return getDb()
      .select()
      .from(payments)
      .where(and(eq(payments.userId, userId), eq(payments.status, "paid"), gte(payments.paidAt, since)))
      .orderBy(desc(payments.id));
  },

  async markWithdrawn(payment, withdrawalId) {
    const owed = payment.subscriptionId
      ? eq(payments.subscriptionId, payment.subscriptionId)
      : eq(payments.id, payment.id);
    return getDb()
      .update(payments)
      .set({ withdrawalId })
      .where(and(owed, eq(payments.status, "paid"), isNull(payments.withdrawalId)))
      .returning();
  },

  async findRefundsDue(before) {
    return getDb()
      .select(getTableColumns(payments))
      .from(payments)
      .innerJoin(withdrawals, eq(withdrawals.id, payments.withdrawalId))
      .where(and(isNull(payments.refundedAt), lte(withdrawals.createdAt, before)))
      .orderBy(asc(payments.id));
  },

  async markRefunded(id, at) {
    await getDb().update(payments).set({ refundedAt: at }).where(eq(payments.id, id));
  },

  async findUnconfirmed(since, before) {
    return getDb()
      .select()
      .from(payments)
      .where(
        and(
          eq(payments.status, "paid"),
          isNull(payments.confirmedAt),
          isNotNull(payments.subscriptionId),
          isNotNull(payments.email),
          gte(payments.paidAt, since),
          lte(payments.paidAt, before),
        ),
      )
      .orderBy(asc(payments.id));
  },

  async markConfirmed(id, at) {
    await getDb().update(payments).set({ confirmedAt: at }).where(eq(payments.id, id));
  },
};
