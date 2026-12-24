/** What the server keeps of a passkey: the private half never leaves the learner's device. */
export interface PasskeyCredential {
  id: string;
  /** base64url. */
  publicKey: string;
  /** Uses reported by the device; synced passkeys always say 0. */
  counter: number;
}

/** The browser's answer to a request, as it came. Only `id` is read before it is checked. */
export interface PasskeyAnswer {
  id: string;
  [field: string]: unknown;
}

/** A request for the browser, passed to it whole. */
export interface PasskeyRequest {
  challenge: string;
}

/** WebAuthn at its boundary: builds the requests and checks the signed answers. */
export interface PasskeyVerifier {
  /** `existing` keeps a device from making a second passkey for the same account. */
  creationRequest(owner: { handle: string; name: string; existing: string[] }): Promise<PasskeyRequest>;
  signInRequest(): Promise<PasskeyRequest>;
  /** The challenge the answer claims to be for; null = not readable. */
  challengeOf(answer: PasskeyAnswer): string | null;
  /** null = forged, made for another site, or the person was not checked by the device. */
  verifyCreation(answer: PasskeyAnswer, challenge: string): Promise<PasskeyCredential | null>;
  /** The new counter, or null as above. */
  verifySignIn(answer: PasskeyAnswer, challenge: string, credential: PasskeyCredential): Promise<number | null>;
}
