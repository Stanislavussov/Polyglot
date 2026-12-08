/**
 * Web sessions, end to end through the real app.
 *
 * Spec:
 * - A failed "connect another sign-in method" is a 400: the browser sends every 401
 *   to the login page, which signed the learner out of Settings.
 * - A session past half its life is renewed on use, so an installed app is not
 *   logged out every seven days; a fresh one is left alone.
 * - The API rate limit counts per learner, not per network address: people behind
 *   one school or mobile-carrier address no longer share one budget.
 */
import { describe, expect, it } from "vitest";
import { SESSION_TTL_SECONDS } from "../../auth/session-cookie.js";
import { uniqueTelegramId } from "../../test-helpers/integration/id-factory.js";
import { arrangeWebLearner, createWebHarness } from "../../test-helpers/integration/web-harness.js";

const API_BUDGET_PER_MINUTE = 120;

function setCookie(headers: Record<string, string | string[] | number | undefined>): string | undefined {
  const value = headers["set-cookie"];
  return Array.isArray(value) ? value.join("\n") : typeof value === "string" ? value : undefined;
}

describe("web session (integration)", () => {
  it("answers a failed sign-in link with 400 and keeps the learner signed in", async () => {
    // Arrange
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId());
    const browser = harness.as(userId);

    // Act
    const link = await browser.post("/api/auth/link/telegram", { id: 1, auth_date: 1, hash: "forged" });
    const me = await browser.get("/api/me");

    // Assert
    expect(link.status).toBe(400);
    expect(me.status).toBe(200);
  });

  it("renews a session that has lived past half its life", async () => {
    // Arrange
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId());

    // Act
    const old = await harness.as(userId, { issuedSecondsAgo: Math.ceil(SESSION_TTL_SECONDS * 0.6) }).get("/api/me");
    const fresh = await harness.as(userId).get("/api/me");

    // Assert
    expect(old.status).toBe(200);
    expect(setCookie(old.headers)).toMatch(/learn_session=[^;]+; .*Max-Age=/);
    expect(setCookie(fresh.headers)).toBeUndefined();
  });

  it("gives each learner their own request budget, even from the same address", async () => {
    // Arrange
    const harness = await createWebHarness();
    const busy = harness.as(await arrangeWebLearner(uniqueTelegramId()));
    const neighbour = harness.as(await arrangeWebLearner(uniqueTelegramId()));

    // Act
    for (let i = 0; i < API_BUDGET_PER_MINUTE; i++) await busy.get("/api/auth/config");
    const overBudget = await busy.get("/api/auth/config");
    const neighbourCall = await neighbour.get("/api/auth/config");

    // Assert
    expect(overBudget.status).toBe(429);
    expect(neighbourCall.status).toBe(200);
  });
});
