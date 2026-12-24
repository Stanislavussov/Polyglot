import type { User } from "./user.repository.js";

/** A throwaway learner an admin made to see the product as a newcomer does. */
export interface TestAccount {
  id: number;
  plan: string;
  onboarded: boolean;
  createdAt: Date;
}

export interface TestAccountRepository {
  /** A new, empty account that belongs to `ownerId`. */
  create(ownerId: number): Promise<User>;
  listForOwner(ownerId: number): Promise<TestAccount[]>;
  /** "paid": it holds a real payment, which must outlive the test. "missing": not this owner's test account. */
  remove(id: number, ownerId: number): Promise<"removed" | "paid" | "missing">;
  /** Forgotten ones; those with a payment stay. Returns how many went. */
  removeCreatedBefore(date: Date): Promise<number>;
}
