import type { PasskeyAnswer, PasskeyVerifier } from "@polyglot/core";
import {
  type AuthenticationResponseJSON,
  generateAuthenticationOptions,
  generateRegistrationOptions,
  type RegistrationResponseJSON,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import { decodeClientDataJSON } from "@simplewebauthn/server/helpers";

const SITE_NAME = "Polyglot Monster";

const toBytes = (base64url: string) => new Uint8Array(Buffer.from(base64url, "base64url"));

/** Anything thrown while reading an answer means it is not a genuine one. */
async function orNull<T>(check: () => Promise<T | null>): Promise<T | null> {
  try {
    return await check();
  } catch {
    return null;
  }
}

/**
 * Passkeys: Face ID, a fingerprint or the device's PIN. The browser ties each one to `origin`'s host name for
 * good, so moving the site to another host leaves every passkey behind.
 * The device must check the person ("required"): a passkey is the only proof asked for.
 */
export function createPasskeyVerifier(origin: string): PasskeyVerifier {
  const rpID = new URL(origin).hostname;

  return {
    creationRequest: ({ handle, name, existing }) =>
      generateRegistrationOptions({
        rpName: SITE_NAME,
        rpID,
        userID: toBytes(handle),
        userName: name,
        userDisplayName: name,
        excludeCredentials: existing.map((id) => ({ id })),
        // Kept on the device, so signing in needs no name typed first.
        authenticatorSelection: { residentKey: "required", userVerification: "required" },
      }),

    signInRequest: () => generateAuthenticationOptions({ rpID, userVerification: "required" }),

    challengeOf(answer: PasskeyAnswer): string | null {
      try {
        const { clientDataJSON } = (answer as unknown as RegistrationResponseJSON).response;
        const { challenge } = decodeClientDataJSON(clientDataJSON);
        return typeof challenge === "string" ? challenge : null;
      } catch {
        return null;
      }
    },

    verifyCreation: (answer, challenge) =>
      orNull(async () => {
        const result = await verifyRegistrationResponse({
          response: answer as unknown as RegistrationResponseJSON,
          expectedChallenge: challenge,
          expectedOrigin: origin,
          expectedRPID: rpID,
          requireUserVerification: true,
        });
        if (!result.verified) return null;
        const { id, publicKey, counter } = result.registrationInfo.credential;
        return { id, publicKey: Buffer.from(publicKey).toString("base64url"), counter };
      }),

    verifySignIn: (answer, challenge, credential) =>
      orNull(async () => {
        const result = await verifyAuthenticationResponse({
          response: answer as unknown as AuthenticationResponseJSON,
          expectedChallenge: challenge,
          expectedOrigin: origin,
          expectedRPID: rpID,
          credential: { id: credential.id, publicKey: toBytes(credential.publicKey), counter: credential.counter },
          requireUserVerification: true,
        });
        return result.verified ? result.authenticationInfo.newCounter : null;
      }),
  };
}
