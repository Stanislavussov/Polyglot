/**
 * Spec — settings pages show only what the product reads.
 * 1. A row saved before a setting was taken out does not bring it back: the panel renders whatever the API sends.
 * 2. With no row, or one that no longer fits, the defaults are shown.
 */
import Fastify from "fastify";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@polyglot/adapter-db", () => ({ systemSettingsRepository: { get: mocks.get, set: vi.fn() } }));

import { notificationRoutes } from "./notifications.js";
import { videoVocabularyRoutes } from "./video-vocabulary.js";

const app = Fastify();
await app.register(notificationRoutes);
await app.register(videoVocabularyRoutes);

async function read(url: string, stored: unknown): Promise<unknown> {
  mocks.get.mockResolvedValueOnce(stored);
  return (await app.inject({ method: "GET", url })).json();
}

const video = { minPhrases: 4, maxPhrases: 9, extractionModelId: "test/model" };

describe("stored settings", () => {
  afterEach(() => vi.clearAllMocks());

  it("leave out what was taken out", async () => {
    const old = { defaultTime: "08:30", defaultType: "srs", inactivityDays: 14, notificationTimesLimit: 12 };
    expect(await read("/notifications", old)).toEqual({ defaultTime: "08:30" });
    expect(await read("/video-vocabulary", { monthlyLimit: 3, ...video })).toEqual(video);
  });

  it.each([null, { defaultTime: "late", minPhrases: 0 }])("fall back to the defaults: %j", async (stored) => {
    expect(await read("/notifications", stored)).toEqual({ defaultTime: "19:00" });
    expect(await read("/video-vocabulary", stored)).toMatchObject({ minPhrases: 15, maxPhrases: 40 });
  });
});
