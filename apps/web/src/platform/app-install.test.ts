import { describe, expect, it } from "vitest";
import { installedHere } from "./app-install";

describe("installedHere", () => {
  it("knows the app is installed when the browser lists this site's own app", async () => {
    expect(await installedHere({ getInstalledRelatedApps: async () => [{ platform: "webapp" }] })).toBe(true);
  });

  it("says no when nothing is installed", async () => {
    expect(await installedHere({ getInstalledRelatedApps: async () => [] })).toBe(false);
  });

  it("cannot know where the browser has no such question, or refuses it", async () => {
    expect(await installedHere({})).toBe(false);
    expect(await installedHere({ getInstalledRelatedApps: () => Promise.reject(new Error("not allowed")) })).toBe(
      false,
    );
  });
});
