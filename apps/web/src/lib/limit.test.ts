import { describe, expect, it } from "vitest";
import { ApiError } from "./api";
import { formatReset } from "./format";
import { limitFromError, limitMessageKeys } from "./limit";

describe("limitFromError", () => {
  it("reads any reached allowance the server describes, whatever its error code", () => {
    const err = new ApiError(429, {
      code: "mentor_limit",
      limit: 3,
      limitKind: "mentor",
      offer: "upgrade",
      resetAt: "2026-12-10T12:00:00Z",
    });
    expect(limitFromError(err)).toEqual({ kind: "mentor", offer: "upgrade", resetAt: "2026-12-10T12:00:00Z" });
  });

  it("is not a limit when the answer does not describe one", () => {
    expect(limitFromError(new ApiError(429, { code: "too_many" }))).toBeNull();
    expect(limitFromError(new Error("offline"))).toBeNull();
  });
});

describe("limitMessageKeys", () => {
  // @business a free learner is offered the plans; the CTA is the prominent one
  it("pairs the limit's own sentence with the tone's", () => {
    expect(limitMessageKeys({ kind: "mentor", offer: "upgrade", resetAt: null })).toEqual({
      fact: "web.limit.fact.mentor",
      tail: "web.limit.tail.upgrade",
      cta: "web.limit.seePlans",
    });
  });

  // @business a paying learner is thanked and only shown a quiet comparison link
  it("thanks a paying learner and offers only a quiet comparison", () => {
    expect(limitMessageKeys({ kind: "grammarCheck", offer: "gentle", resetAt: null })).toEqual({
      fact: "web.limit.fact.grammarCheck",
      tail: "web.limit.tail.gentle",
      cta: "web.limit.compare",
    });
  });

  it("sells nothing on the top plan", () => {
    expect(limitMessageKeys({ kind: "talkMonth", offer: "rest", resetAt: null }).cta).toBeNull();
  });

  it("never says 'wait' for an allowance that does not come back", () => {
    expect(limitMessageKeys({ kind: "talkOnce", offer: "upgrade", resetAt: null }).tail).toBe(
      "web.limit.tail.upgradeOnce",
    );
  });
});

describe("formatReset", () => {
  const now = Date.parse("2026-12-09T12:00:00Z");
  it("names a monthly reset in days, not hundreds of hours", () => {
    expect(formatReset("2027-01-01T00:00:00Z", "en", now)).toBe("in 23 days");
  });
  it("keeps hours for a reset later today", () => {
    expect(formatReset("2026-12-09T15:00:00Z", "en", now)).toBe("in 3 hours");
  });
});
