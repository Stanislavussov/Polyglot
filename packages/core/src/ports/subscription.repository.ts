import type { SubscriptionPlan } from "./user.repository.js";

export type SubscriptionStatus = "active" | "past_due" | "canceled" | "expired" | "withdrawn";

export interface Subscription {
  id: number;
  userId: number;
  plan: SubscriptionPlan;
  status: SubscriptionStatus;
  provider: string;
  externalId: string | null;
  currentPeriodEnd: Date;
  /** The customer turned the monthly charge off: the paid period still runs to its end. */
  renewalCanceledAt: Date | null;
  /** The running period this one closed when it was opened. */
  replacesId: number | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateSubscriptionInput {
  userId: number;
  plan: SubscriptionPlan;
  currentPeriodEnd: Date;
  provider?: string;
  externalId?: string | null;
  replacesId?: number | null;
  /**
   * Creation instant, when the caller needs it to come from the same clock as
   * `currentPeriodEnd`. Omitted, the database stamps `now()` — fine for a bought
   * subscription, but not for a trial: `hasBeenExtended` compares the two, and
   * mixing the application's clock with the database's turns that comparison
   * into "is this host ahead of that one".
   */
  createdAt?: Date;
}

export interface SubscriptionRepository {
  /**
   * Runs `change` as one all-or-nothing step, one at a time per user: money, period and plan pointer move together,
   * and two notifications, a gift and the nightly sweep never interleave. No network calls inside.
   */
  withPlanLock<T>(userId: number, change: () => Promise<T>): Promise<T>;
  findById(id: number): Promise<Subscription | null>;
  create(input: CreateSubscriptionInput): Promise<Subscription>;
  findActiveByUser(userId: number): Promise<Subscription | null>;
  /**
   * Any trial row this user has ever held, whatever its status. This is the
   * once-per-account guard for the onboarding trial, which is why it must not
   * filter on status: an expired or superseded trial still means the gift is
   * spent, or re-running onboarding would hand out Plus forever.
   */
  findTrialByUser(userId: number): Promise<Subscription | null>;
  /** When the last period nobody paid for ends or ended (trial, reward, given plan); null when there was none. */
  findUnbilledEnd(userId: number): Promise<Date | null>;
  /**
   * Trial rows whose period ends inside `[since, cutoff]` — the lifecycle sweep
   * set. Status is deliberately unfiltered: the renewal sweep may already have
   * expired a row before the lifecycle cron reaches it, and the closing message
   * is still owed to that user.
   */
  findTrialsEndingBetween(since: Date, cutoff: Date): Promise<Subscription[]>;
  /** Active subscriptions whose paid period has ended by `now` — the cron sweep set. */
  findExpired(now: Date): Promise<Subscription[]>;
  /** Every period that closed `id` when it was opened, whatever became of it since. */
  findReplacements(id: number): Promise<Subscription[]>;
  /** Moves the end of an active period; a closed one is never reopened. */
  extend(id: number, newPeriodEnd: Date): Promise<void>;
  updateStatus(id: number, status: SubscriptionStatus): Promise<void>;
  /** Another plan for the rest of the same period. */
  changePlan(id: number, plan: SubscriptionPlan): Promise<void>;
  /** `null` turns the renewal back on. */
  setRenewalCanceledAt(id: number, at: Date | null): Promise<void>;
}
