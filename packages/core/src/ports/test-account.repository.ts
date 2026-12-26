import type { CreateSubscriptionInput, SubscriptionStatus } from "./subscription.repository.js";
import type { SubscriptionPlan, User } from "./user.repository.js";

/** A throwaway learner an admin made to see the product as a newcomer does. */
export interface TestAccount {
  id: number;
  plan: string;
  onboarded: boolean;
  createdAt: Date;
}

/** A site user with the Admin role: test accounts belong to one, and their links are written to them. */
export interface TestAccountOwner {
  id: number;
  username: string | null;
  hasTelegram: boolean;
}

export interface TestAccountLink {
  token: string;
  expiresAt: Date;
}

export interface OwnedTestAccount extends TestAccount {
  owner: TestAccountOwner;
  /** null: used, expired or never made. */
  link: TestAccountLink | null;
}

/** The plan a test account is on from the start, and the period behind it. */
export interface TestAccountStart {
  plan: SubscriptionPlan;
  period: Omit<CreateSubscriptionInput, "userId"> & { status: SubscriptionStatus };
}

export interface TestAccountRepository {
  /** A new, empty account that belongs to `ownerId`; without `start` it is any newcomer's. */
  create(ownerId: number, start?: TestAccountStart): Promise<User>;
  isTestAccount(userId: number): Promise<boolean>;
  listForOwner(ownerId: number): Promise<TestAccount[]>;
  /** Every owner's, newest first. */
  listAll(now: Date): Promise<OwnedTestAccount[]>;
  /** Active admins of the site. */
  listOwners(): Promise<TestAccountOwner[]>;
  /** Replaces the account's earlier link. false: there is no such test account. */
  setLink(id: number, link: TestAccountLink): Promise<boolean>;
  /** The account behind a live link, once: the link is gone after this. */
  takeLink(token: string, now: Date): Promise<number | null>;
  /** Live links the bot has not written to their owners yet, each given out once. */
  takeUntoldLinks(now: Date): Promise<{ id: number; ownerId: number; token: string }[]>;
  /**
   * "paid": it holds a real payment, which must outlive the test. "missing": not a test account, or not one of
   * `ownerId` when that is given.
   */
  remove(id: number, ownerId?: number): Promise<"removed" | "paid" | "missing">;
  /** All of them, or those made before `date`; those with a payment stay. Returns how many went. */
  removeAll(date?: Date): Promise<number>;
}
