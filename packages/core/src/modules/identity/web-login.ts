import type { WebLoginRepository } from "../../ports/web-login.repository.js";
import { loginChallenge } from "./login-link.js";

const APPROVAL_TTL_MS = 5 * 60 * 1000;

export function createWebLogin(approvals: WebLoginRepository) {
  return {
    /** The person confirmed in the bot that the page behind this challenge is theirs. */
    approve: (challenge: string, userId: number): Promise<void> =>
      approvals.approve(challenge, userId, new Date(Date.now() + APPROVAL_TTL_MS)),
    /** The page's own secret proves it began this sign-in. */
    claim: async (secret: string): Promise<number | null> => approvals.claim(await loginChallenge(secret)),
  };
}
