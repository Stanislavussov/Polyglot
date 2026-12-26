/**
 * Spec — what is still being tried out, before the server has answered:
 * 1. On a first visit it is not offered to anybody.
 * 2. On the next visit it is there at once for whoever had it, and without a lock: a wrong lock is worse than a late one.
 * 3. What was closed since is not offered on the visit after. A broken or missing storage only means waiting.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Me } from "../lib/types";
import { api } from "../platform/api";
import { me, refreshMe } from "./me";
import { featureAccess } from "./paid-features";
import { restoreTriedOut } from "./tried-out";

const store = new Map<string, string>();

async function visit(access: Partial<NonNullable<Me["access"]>>): Promise<void> {
  vi.spyOn(api, "me").mockResolvedValue({ access } as Me);
  await refreshMe();
}
function openAgain(): void {
  me.value = null;
  restoreTriedOut();
}

beforeEach(() => {
  store.clear();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  });
  openAgain();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("what is still being tried out", () => {
  it("waits for the first answer, then is there at once", async () => {
    expect(featureAccess("memes")).toBe("off");
    await visit({ memes: "ok", rules: "locked", path: "off" });
    expect(featureAccess("rules")).toBe("locked");
    openAgain();
    expect([featureAccess("memes"), featureAccess("rules"), featureAccess("path")]).toEqual(["ok", "ok", "off"]);
  });

  it("is gone once it was closed", async () => {
    await visit({ memes: "ok" });
    await visit({ memes: "off" });
    openAgain();
    expect(featureAccess("memes")).toBe("off");
  });

  it("waits when the storage is broken", () => {
    store.set("web.triedOut", "{");
    openAgain();
    expect(featureAccess("memes")).toBe("off");
  });
});
