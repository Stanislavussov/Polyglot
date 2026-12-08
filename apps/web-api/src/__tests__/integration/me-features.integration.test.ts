/**
 * What the web shell may offer, answered once by /api/me.
 *
 * Spec:
 * - "What's new" is for testers and admins: an ordinary learner is told no up front, so the
 *   page never asks /api/changes and collects a 403.
 * - Progress is a menu item only while the motivation feature is switched on; switched off,
 *   the menu leaves it out instead of opening a page that says "not available".
 */
import { describe, expect, it } from "vitest";
import { uniqueTelegramId } from "../../test-helpers/integration/id-factory.js";
import { arrangeWebLearner, createWebHarness } from "../../test-helpers/integration/web-harness.js";

describe("GET /api/me features (integration)", () => {
  it("tells an ordinary learner that What's new is not theirs", async () => {
    // Arrange
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId());

    // Act
    const me = await harness.as(userId).get("/api/me");

    // Assert
    expect(me.status).toBe(200);
    expect((me.body as { features: { changes: boolean; progress: boolean } }).features.changes).toBe(false);
  });

  it("reports Progress off while motivation is switched off", async () => {
    // Arrange
    const harness = await createWebHarness((base) => ({
      settings: Object.assign(Object.create(base.settings), {
        getMotivationConfig: async () => ({ ...(await base.settings.getMotivationConfig()), enabled: false }),
      }),
    }));
    const userId = await arrangeWebLearner(uniqueTelegramId());

    // Act
    const me = await harness.as(userId).get("/api/me");

    // Assert
    expect((me.body as { features: { changes: boolean; progress: boolean } }).features.progress).toBe(false);
  });

  it("reports Progress on while motivation is switched on", async () => {
    // Arrange
    const harness = await createWebHarness((base) => ({
      settings: Object.assign(Object.create(base.settings), {
        getMotivationConfig: async () => ({ ...(await base.settings.getMotivationConfig()), enabled: true }),
      }),
    }));
    const userId = await arrangeWebLearner(uniqueTelegramId());

    // Act
    const me = await harness.as(userId).get("/api/me");

    // Assert
    expect((me.body as { features: { changes: boolean; progress: boolean } }).features.progress).toBe(true);
  });
});
