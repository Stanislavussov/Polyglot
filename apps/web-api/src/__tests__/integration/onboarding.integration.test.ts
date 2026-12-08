/**
 * Web onboarding, end to end through the real app.
 *
 * Spec:
 * - Onboarding cannot be completed before the learner has chosen what they learn:
 *   the menu used to let them skip the steps and land on a translator with no languages.
 * - The saved step is reported, so the page resumes where the learner left off.
 */
import { userRepository } from "@polyglot/adapter-db";
import { describe, expect, it } from "vitest";
import { uniqueTelegramId } from "../../test-helpers/integration/id-factory.js";
import { createWebHarness } from "../../test-helpers/integration/web-harness.js";

async function newcomer(): Promise<number> {
  return (await userRepository.create({ telegramId: uniqueTelegramId(), username: "newcomer" })).id;
}

describe("web onboarding (integration)", () => {
  it("refuses to finish before any learning language was chosen", async () => {
    // Arrange
    const harness = await createWebHarness();
    const userId = await newcomer();

    // Act
    const response = await harness.as(userId).post("/api/onboarding/complete");

    // Assert
    expect(response.status).toBe(409);
    expect(response.body).toEqual({ code: "languages_missing" });
    expect((await userRepository.findById(userId))?.onboarded).toBe(false);
  });

  it("finishes once the native and learning languages are saved, and resumes from the saved step", async () => {
    // Arrange
    const harness = await createWebHarness();
    const userId = await newcomer();
    const browser = harness.as(userId);
    await userRepository.updateSettings(userId, {
      interfaceLang: "ru",
      nativeLang: "ru",
      learningLangs: ["de"],
      lastSourceLang: null,
    });
    await browser.post("/api/onboarding/step", { step: "demo" });

    // Act
    const status = (await browser.get("/api/onboarding")).body as { step: number; onboarded: boolean };
    const complete = await browser.post("/api/onboarding/complete");

    // Assert
    expect(status).toMatchObject({ step: 3, onboarded: false });
    expect(complete.status).toBe(200);
    expect((await userRepository.findById(userId))?.onboarded).toBe(true);
  });
});
