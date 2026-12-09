import { ApiError } from "./api";

/** Mirrors `LimitKind` in core; the web app takes core's strings, not its code. */
export type LimitKind =
  | "translations"
  | "aiCredits"
  | "mentor"
  | "grammarCheck"
  | "video"
  | "talkMonth"
  | "talkOnce"
  | "talkTrial"
  | "dailyCeiling";

/** `upgrade`: not paying, a bigger plan helps. `gentle`: paying, a bigger plan helps. `rest`: nothing to sell. */
export type LimitOffer = "upgrade" | "gentle" | "rest";

export interface LimitInfo {
  kind: LimitKind;
  offer: LimitOffer;
  resetAt: string | null;
}

/** Allowances that do not come back on their own, so the copy must not ask the learner to wait. */
const NO_RESET: ReadonlySet<LimitKind> = new Set(["talkOnce", "talkTrial"]);

/** A reached allowance, from any 429 the server describes with `limitKind`; null for every other error. */
export function limitFromError(err: unknown): LimitInfo | null {
  if (!(err instanceof ApiError) || !err.body.limitKind || !err.body.offer) return null;
  return { kind: err.body.limitKind, offer: err.body.offer, resetAt: err.body.resetAt ?? null };
}

export function limitMessageKeys(limit: LimitInfo): { fact: string; tail: string; cta: string | null } {
  const tail =
    limit.offer === "upgrade" && NO_RESET.has(limit.kind)
      ? "web.limit.tail.upgradeOnce"
      : `web.limit.tail.${limit.offer}`;
  const cta = limit.offer === "upgrade" ? "web.limit.seePlans" : limit.offer === "gentle" ? "web.limit.compare" : null;
  return { fact: `web.limit.fact.${limit.kind}`, tail, cta };
}
