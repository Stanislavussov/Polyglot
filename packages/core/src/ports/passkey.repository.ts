import type { PasskeyCredential } from "./passkey.port.js";

/** What a challenge was given out for. */
export interface PasskeyChallenge {
  /** The account id the new passkey will carry; null = a sign-in. */
  handle: string | null;
  /** The signed-in learner adding a passkey; null = a sign-up or a sign-in. */
  userId: number | null;
}

export interface PasskeyRepository {
  saveChallenge(challenge: string, purpose: PasskeyChallenge, expiresAt: Date): Promise<void>;
  /** Once: the challenge is gone after this. null = unknown, used or expired. */
  takeChallenge(challenge: string): Promise<PasskeyChallenge | null>;
  find(credentialId: string): Promise<(PasskeyCredential & { userId: number }) | null>;
  listIds(userId: number): Promise<string[]>;
  save(userId: number, credential: PasskeyCredential): Promise<void>;
  setCounter(credentialId: string, counter: number): Promise<void>;
}
