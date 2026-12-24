import type { IdentityRepository } from "../../ports/identity.repository.js";
import type { PasskeyAnswer, PasskeyCredential, PasskeyRequest, PasskeyVerifier } from "../../ports/passkey.port.js";
import type { PasskeyChallenge, PasskeyRepository } from "../../ports/passkey.repository.js";
import type { User } from "../../ports/user.repository.js";
import type { Accounts, LinkOutcome } from "./accounts.js";
import { newLoginSecret } from "./login-link.js";

export const PASSKEY_CHANNEL = "passkey";
/** What the device's own list of passkeys shows for an account that has no name yet. */
const UNNAMED = "Polyglot Monster";
// The browser's own window gives up after a minute; the rest is for a slow network.
const CHALLENGE_TTL_MS = 5 * 60 * 1000;

export interface PasskeyDeps {
  verifier: PasskeyVerifier;
  passkeys: PasskeyRepository;
  accounts: Accounts;
  identities: Pick<IdentityRepository, "findExternalId">;
}

/**
 * An account has one `identities` row for passkeys, whose external id is the random handle every passkey of
 * that account carries, so a learner can have one passkey per device and still be one account.
 */
export function createPasskeys({ verifier, passkeys, accounts, identities }: PasskeyDeps) {
  async function remember(request: PasskeyRequest, purpose: PasskeyChallenge): Promise<PasskeyRequest> {
    await passkeys.saveChallenge(request.challenge, purpose, new Date(Date.now() + CHALLENGE_TTL_MS));
    return request;
  }

  async function takeChallenge(answer: PasskeyAnswer): Promise<(PasskeyChallenge & { challenge: string }) | null> {
    const challenge = verifier.challengeOf(answer);
    const purpose = challenge === null ? null : await passkeys.takeChallenge(challenge);
    return challenge === null || purpose === null ? null : { ...purpose, challenge };
  }

  /** `userId` must be the one the request was made for: an answer cannot move from a sign-up to an account. */
  async function checkCreation(
    answer: PasskeyAnswer,
    userId: number | null,
  ): Promise<{ handle: string; credential: PasskeyCredential } | null> {
    const asked = await takeChallenge(answer);
    if (!asked || asked.handle === null || asked.userId !== userId) return null;
    const credential = await verifier.verifyCreation(answer, asked.challenge);
    // An id that is already someone's would hand them this account, or take theirs.
    if (!credential || (await passkeys.find(credential.id))) return null;
    return { handle: asked.handle, credential };
  }

  return {
    async signUpRequest(): Promise<PasskeyRequest> {
      const handle = newLoginSecret();
      const request = await verifier.creationRequest({ handle, name: UNNAMED, existing: [] });
      return remember(request, { handle, userId: null });
    },

    async signUp(answer: PasskeyAnswer): Promise<{ user: User; created: boolean } | null> {
      const made = await checkCreation(answer, null);
      if (!made) return null;
      const signedIn = await accounts.signIn({ channel: PASSKEY_CHANNEL, externalId: made.handle });
      await passkeys.save(signedIn.user.id, made.credential);
      return signedIn;
    },

    async signInRequest(): Promise<PasskeyRequest> {
      return remember(await verifier.signInRequest(), { handle: null, userId: null });
    },

    /** The owner of the passkey, or null. */
    async signIn(answer: PasskeyAnswer): Promise<number | null> {
      const asked = await takeChallenge(answer);
      if (!asked || asked.handle !== null) return null;
      const credential = await passkeys.find(answer.id);
      if (!credential) return null;
      const counter = await verifier.verifySignIn(answer, asked.challenge, credential);
      if (counter === null) return null;
      if (counter !== credential.counter) await passkeys.setCounter(credential.id, counter);
      return credential.userId;
    },

    async linkRequest(user: Pick<User, "id" | "username">): Promise<PasskeyRequest> {
      const handle = (await identities.findExternalId(user.id, PASSKEY_CHANNEL)) ?? newLoginSecret();
      const existing = await passkeys.listIds(user.id);
      const request = await verifier.creationRequest({ handle, name: user.username ?? UNNAMED, existing });
      return remember(request, { handle, userId: user.id });
    },

    async link(userId: number, answer: PasskeyAnswer): Promise<LinkOutcome | null> {
      const made = await checkCreation(answer, userId);
      if (!made) return null;
      const outcome = await accounts.link(userId, { channel: PASSKEY_CHANNEL, externalId: made.handle });
      if (outcome === "linked" || outcome === "already") await passkeys.save(userId, made.credential);
      return outcome;
    },
  };
}
