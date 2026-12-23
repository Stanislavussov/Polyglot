/**
 * What the web shell may offer, answered once by /api/me.
 *
 * Spec:
 * - The web has no "What's new" list, so /api/me offers none — to a tester neither.
 * - Progress is a menu item only while the motivation feature is switched on; switched off,
 *   the menu leaves it out instead of opening a page that says "not available".
 * - Kids mode is offered to testers only while they try it.
 */
import { describe, expect, it } from "vitest";
import { uniqueTelegramId } from "../../test-helpers/integration/id-factory.js";
import { arrangeWebLearner, createWebHarness } from "../../test-helpers/integration/web-harness.js";

describe("GET /api/me features (integration)", () => {
  it("offers no What's new, even to a tester", async () => {
    // Arrange
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId());
    await harness.services.userRepository.updateAudienceGroup(userId, "tester");

    // Act
    const me = await harness.as(userId).get("/api/me");

    // Assert
    expect(me.status).toBe(200);
    expect((me.body as { features: Record<string, boolean> }).features).not.toHaveProperty("changes");
  });

  it.each([
    ["tester", true],
    ["product", false],
  ] as const)("offers kids mode to a %s: %s", async (group, offered) => {
    // Arrange
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId());
    await harness.services.userRepository.updateAudienceGroup(userId, group);

    // Act
    const me = await harness.as(userId).get("/api/me");

    // Assert
    expect((me.body as { features: { kids: boolean } }).features.kids).toBe(offered);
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
    expect((me.body as { features: { progress: boolean } }).features.progress).toBe(false);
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
    expect((me.body as { features: { progress: boolean } }).features.progress).toBe(true);
  });
});
