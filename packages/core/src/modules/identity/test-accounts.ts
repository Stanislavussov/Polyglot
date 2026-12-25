import type { TestAccountRepository } from "../../ports/test-account.repository.js";
import type { User, UserRepository } from "../../ports/user.repository.js";
import { newLoginSecret } from "./login-link.js";

/** The sweep runs once a night, so an account lives between one and two days. */
const ACCOUNT_TTL_MS = 24 * 60 * 60 * 1000;
const LINK_TTL_MS = 60 * 60 * 1000;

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
  accounts.removeAll(new Date(now.getTime() - ACCOUNT_TTL_MS));

/** One account's way in on any device: works once, for an hour, and replaces the link made before it. */
export async function makeTestAccountLink(accounts: TestAccountRepository, id: number, now: Date): Promise<boolean> {
  return accounts.setLink(id, { token: newLoginSecret(), expiresAt: new Date(now.getTime() + LINK_TTL_MS) });
}

/** The token stays behind `#`: browsers do not send it, so neither a server log nor Telegram's preview sees it. */
export const testAccountUrl = (webAppOrigin: string, token: string): string => `${webAppOrigin}/test/#${token}`;
