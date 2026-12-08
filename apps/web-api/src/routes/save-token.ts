/**
 * The web has no session to keep a shown card in (the bot keeps `lastTranslation`), so
 * the translate response carries the card back to the browser signed: Save then stores
 * exactly what was shown, without a second AI call, and nobody can save a forged card.
 */
import type { TranslateOutput } from "@polyglot/core";
import { signToken, verifyToken } from "./signed-token.js";

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
// Changing it voids every save token already handed out.
const PURPOSE = "translate-save-token";

export interface SavePayload {
  userId: number;
  inputType: "word" | "phrase";
  output: TranslateOutput;
}

export function signSaveToken(secret: string, payload: SavePayload, now = Date.now()): string {
  return signToken(secret, PURPOSE, payload, TOKEN_TTL_MS, now);
}

/** `null` for a forged, damaged or expired token. */
export function verifySaveToken(secret: string, token: string, now = Date.now()): SavePayload | null {
  const parsed = verifyToken(secret, PURPOSE, token, now);
  if (!parsed) return null;
  // Signed by this server, so the shape is ours; the cast only restores the type JSON dropped.
  return { userId: parsed.userId, inputType: parsed.inputType, output: parsed.output } as SavePayload;
}
