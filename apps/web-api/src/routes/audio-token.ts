/**
 * A speaker on an unsaved translate card. The card lives only in the browser, so each
 * speaker carries the text the server chose for it, signed: the voice always says the
 * word the card shows, and nobody can spend synthesis on free text.
 */
import { z } from "zod";
import { signToken, verifyToken } from "./signed-token.js";

// Long enough for a card reopened from the page's history the same week.
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const PURPOSE = "translate-audio-token";

const payloadSchema = z.object({ userId: z.number().int(), lang: z.string().min(2).max(8), text: z.string().min(1) });

export type AudioPayload = z.infer<typeof payloadSchema>;

export function signAudioToken(secret: string, payload: AudioPayload, now = Date.now()): string {
  return signToken(secret, PURPOSE, payload, TOKEN_TTL_MS, now);
}

/** `null` for a forged, damaged, expired or other-purpose token. */
export function verifyAudioToken(secret: string, token: string, now = Date.now()): AudioPayload | null {
  const parsed = payloadSchema.safeParse(verifyToken(secret, PURPOSE, token, now));
  return parsed.success ? parsed.data : null;
}
