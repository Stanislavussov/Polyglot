import {
  browserSupportsWebAuthn,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  startAuthentication,
  startRegistration,
} from "@simplewebauthn/browser";
import { api } from "../platform/api";
import { inTelegramBrowser } from "../vue/pwa-runtime";

/**
 * Whether this browser can; whether they are offered at all is the server's word (`authConfig`).
 * Telegram's own browser may offer passkeys, but its app is not allowed to use this site's.
 */
export const passkeysWork = (): boolean => browserSupportsWebAuthn() && !inTelegramBrowser();

export type PasskeyFailure = "cancelled" | "on-device" | "failed";

/** The browser says the same for "closed the window", "waited too long" and "no passkey here". */
export function passkeyFailure(error: unknown): PasskeyFailure {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "AbortError") return "cancelled";
  return name === "InvalidStateError" ? "on-device" : "failed";
}

const make = async (request: Promise<PublicKeyCredentialCreationOptionsJSON>) =>
  startRegistration({ optionsJSON: await request });

const use = async (request: Promise<PublicKeyCredentialRequestOptionsJSON>) =>
  startAuthentication({ optionsJSON: await request });

export const signInWithPasskey = async () => api.loginWithPasskey(await use(api.passkeyRequest()));
export const signUpWithPasskey = async () => api.signUpWithPasskey(await make(api.newPasskeyRequest()));
export const addPasskey = async () => api.linkPasskey(await make(api.linkPasskeyRequest()));
