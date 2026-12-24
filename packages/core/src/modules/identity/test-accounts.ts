import type { TestAccountRepository } from "../../ports/test-account.repository.js";
import type { User, UserRepository } from "../../ports/user.repository.js";

export const TEST_ACCOUNT_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

export const canUseTestAccounts = (user: User): boolean => user.isActive && user.audienceGroup === "admin";

export function createTestAccounts(deps: { accounts: TestAccountRepository; users: Pick<UserRepository, "findById"> }) {
  return {
    create: (owner: User): Promise<User> => deps.accounts.create(owner.id),
    list: (owner: User) => deps.accounts.listForOwner(owner.id),
    remove: (id: number, owner: User) => deps.accounts.remove(id, owner.id),
    /** The account to switch to; null for any account that is not this owner's own test one. */
    async open(id: number, owner: User): Promise<User | null> {
      const own = await deps.accounts.listForOwner(owner.id);
      return own.some((account) => account.id === id) ? deps.users.findById(id) : null;
    },
    /** The admin to go back to. Checked again: the role may be gone since the switch. */
    async owner(ownerId: number): Promise<User | null> {
      const user = await deps.users.findById(ownerId);
      return user && canUseTestAccounts(user) ? user : null;
    },
  };
}

export const removeOldTestAccounts = (accounts: TestAccountRepository, now: Date): Promise<number> =>
  accounts.removeCreatedBefore(new Date(now.getTime() - TEST_ACCOUNT_DAYS * DAY_MS));
