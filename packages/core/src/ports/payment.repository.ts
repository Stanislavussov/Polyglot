import type { ChargeStatus } from "./payment.port.js";
import type { SubscriptionPlan } from "./user.repository.js";

/** One charge, whatever channel sold it. `(provider, chargeId)` is unique. */
export interface Payment {
  id: number;
  userId: number;
  plan: SubscriptionPlan;
  provider: string;
  chargeId: string;
  amountMinor: number;
  /** The plan's full monthly price, when paid days of another plan were taken off it; renewals charge this. */
  monthlyAmountMinor: number | null;
  currency: string;
  status: ChargeStatus;
  /** The period this charge paid for; null until it is granted. */
  subscriptionId: number | null;
  /** On a renewal: the end of the period it continues. Null on a first purchase. */
  renewsFrom: Date | null;
  createdAt: Date;
  paidAt: Date | null;
}

export interface CreatePaymentInput {
  userId: number;
  plan: SubscriptionPlan;
  provider: string;
  chargeId: string;
  amountMinor: number;
  monthlyAmountMinor?: number | null;
  currency: string;
  status: ChargeStatus;
  subscriptionId?: number | null;
  renewsFrom?: Date | null;
  /** When it was asked for, if the caller's clock must decide; the database's otherwise. */
  createdAt?: Date;
}

export interface PaymentRepository {
  create(input: CreatePaymentInput): Promise<Payment>;
  findByCharge(provider: string, chargeId: string): Promise<Payment | null>;
  /**
   * `pending → paid`, exactly once: returns the row only to the caller that made
   * the transition, `null` to every later one. The guard against a duplicate
   * notification granting twice.
   */
  claimPaid(id: number, paidAt: Date): Promise<Payment | null>;
  /** The provider's id, once it is known: until then a renewal row carries our order id. */
  setChargeId(id: number, chargeId: string): Promise<void>;
  markFailed(id: number): Promise<void>;
  attachSubscription(id: number, subscriptionId: number): Promise<void>;
  /** Every attempt to renew the period that ends at `renewsFrom`, oldest first. */
  findRenewals(subscriptionId: number, renewsFrom: Date): Promise<Payment[]>;
  /** The newest paid charge for a subscription: its price is repeated while the plan stays the same. */
  findLastPaidForSubscription(subscriptionId: number): Promise<Payment | null>;
}
