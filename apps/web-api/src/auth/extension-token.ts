/**
 * What the browser extension signs in with. Two steps, so that no web page ever holds the token:
 *
 * 1. The extension keeps a random verifier and opens our connect page with its SHA-256 (the
 *    challenge). The signed-in learner presses Connect; the page gets a short-lived code bound to
 *    that challenge and hands it to the extension.
 * 2. The extension swaps code + verifier for its token. A code seen by anyone else is useless
 *    without the verifier.
 *
 * The token names an `extension_connections` row; deleting the row cuts that browser off.
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const CODE_TTL_MS = 2 * 60 * 1000;
/** A card can stay open on a page for hours. */
const SPEECH_TTL_MS = 24 * 60 * 60 * 1000;

type Purpose = "extension-code" | "extension-token" | "extension-speech";

// Keys of their own, so neither can pass as a session JWT or a save token signed with the same secret.
function mac(secret: string, purpose: Purpose, body: string): Buffer {
  const key = createHmac("sha256", secret).update(purpose).digest();
  return createHmac("sha256", key).update(body).digest();
}

function sign(secret: string, purpose: Purpose, fields: (string | number)[]): string {
  const body = fields.join(".");
  return `${body}.${mac(secret, purpose, body).toString("base64url")}`;
}

/** The signed fields, or null for a forged or damaged value. */
function open(secret: string, purpose: Purpose, value: string): string[] | null {
  const cut = value.lastIndexOf(".");
  if (cut <= 0) return null;
  const body = value.slice(0, cut);
  const expected = mac(secret, purpose, body);
  const given = Buffer.from(value.slice(cut + 1), "base64url");
  return given.length === expected.length && timingSafeEqual(given, expected) ? body.split(".") : null;
}

export function signConnectCode(secret: string, userId: number, challenge: string, now = Date.now()): string {
  return sign(secret, "extension-code", [userId, challenge, now + CODE_TTL_MS]);
}

/** The learner who pressed Connect, when the code is fresh and the verifier matches its challenge. */
export function redeemConnectCode(secret: string, code: string, verifier: string, now = Date.now()): number | null {
  const fields = open(secret, "extension-code", code);
  if (!fields) return null;
  const [userId, challenge, expiresAt] = fields;
  if (Number(expiresAt) < now) return null;
  return createHash("sha256").update(verifier).digest("base64url") === challenge ? Number(userId) : null;
}

export interface ExtensionTokenClaims {
  connectionId: number;
  userId: number;
}

export function signExtensionToken(secret: string, claims: ExtensionTokenClaims): string {
  return sign(secret, "extension-token", [claims.connectionId, claims.userId]);
}

/** A genuine signature only: whether the connection still exists is for the caller to check. */
export function readExtensionToken(secret: string, authorization: string | undefined): ExtensionTokenClaims | null {
  const token = /^Bearer (\S+)$/.exec(authorization ?? "")?.[1];
  const fields = token ? open(secret, "extension-token", token) : null;
  return fields ? { connectionId: Number(fields[0]), userId: Number(fields[1]) } : null;
}

export interface SpokenWord {
  lang: string;
  text: string;
}

/** Permission to hear one word we showed this learner: speech costs money, so free text is never spoken. */
export function signSpeechToken(secret: string, userId: number, word: SpokenWord, now = Date.now()): string {
  const packed = Buffer.from(JSON.stringify([word.lang, word.text])).toString("base64url");
  return sign(secret, "extension-speech", [userId, now + SPEECH_TTL_MS, packed]);
}

export function readSpeechToken(secret: string, userId: number, token: string, now = Date.now()): SpokenWord | null {
  const [owner, expiresAt, packed] = open(secret, "extension-speech", token) ?? [];
  if (packed === undefined || Number(owner) !== userId || Number(expiresAt) < now) return null;
  const [lang, text] = JSON.parse(Buffer.from(packed, "base64url").toString()) as [string, string];
  return { lang, text };
}
