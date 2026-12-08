import { createHmac, timingSafeEqual } from "node:crypto";

// A key per purpose, so one kind of token never passes as another, nor as a session JWT signed with the same secret.
function signature(secret: string, purpose: string, body: string): Buffer {
  const key = createHmac("sha256", secret).update(purpose).digest();
  return createHmac("sha256", key).update(body).digest();
}

export function signToken(secret: string, purpose: string, payload: object, ttlMs: number, now: number): string {
  const body = Buffer.from(JSON.stringify({ ...payload, expiresAt: now + ttlMs })).toString("base64url");
  return `${body}.${signature(secret, purpose, body).toString("base64url")}`;
}

/** The signed JSON, or `null` for a forged, damaged or expired token; the caller checks its shape. */
export function verifyToken(
  secret: string,
  purpose: string,
  token: string,
  now: number,
): Record<string, unknown> | null {
  const [body, mac, extra] = token.split(".");
  if (!body || !mac || extra !== undefined) return null;
  const expected = signature(secret, purpose, body);
  const given = Buffer.from(mac, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const parsed: unknown = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (typeof parsed !== "object" || parsed === null) return null;
    const record = parsed as Record<string, unknown>;
    if (typeof record.expiresAt !== "number" || record.expiresAt < now) return null;
    return record;
  } catch {
    return null;
  }
}
