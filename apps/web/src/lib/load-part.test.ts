import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { updateNow } from "../platform/required-update";
import { loadPart } from "./load-part";

vi.mock("../platform/required-update", () => ({ updateNow: vi.fn() }));

const missing = () => Promise.reject(new TypeError("Importing a module script failed."));
const settled = async (promise: Promise<unknown>) => {
  const waiting = Symbol("waiting");
  const later = new Promise((resolve) => setTimeout(resolve, 5, waiting));
  const first = await Promise.race([promise.catch((error: unknown) => error), later]);
  return first === waiting ? "waiting" : first;
};

describe("a part of the site loaded on use", () => {
  let store: Map<string, string>;
  beforeEach(() => {
    store = new Map();
    vi.mocked(updateNow).mockReset().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { onLine: true });
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("is handed over without touching the page when it loads", async () => {
    expect(await loadPart("game", async () => "engine")).toBe("engine");
    expect(updateNow).not.toHaveBeenCalled();
  });

  it("brings the new version when the file is gone, showing no error meanwhile", async () => {
    expect(await settled(loadPart("game", missing))).toBe("waiting");
    expect(updateNow).toHaveBeenCalledOnce();
  });

  it("reports the failure when the reload did not help, instead of reloading again", async () => {
    await settled(loadPart("game", missing));
    await expect(loadPart("game", missing)).rejects.toThrow("Importing");
    expect(updateNow).toHaveBeenCalledOnce();
  });

  it("updates again for a later deploy once the part has loaded", async () => {
    await settled(loadPart("game", missing));
    await loadPart("game", async () => "engine");
    expect(await settled(loadPart("game", missing))).toBe("waiting");
    expect(updateNow).toHaveBeenCalledTimes(2);
  });

  it("leaves the page alone with no connection", async () => {
    vi.stubGlobal("navigator", { onLine: false });
    await expect(loadPart("game", missing)).rejects.toThrow("Importing");
    expect(updateNow).not.toHaveBeenCalled();
  });

  it("reports the failure when the new version cannot be reached, and tries it again next time", async () => {
    vi.mocked(updateNow).mockRejectedValueOnce(new TypeError("offline"));
    await expect(loadPart("game", missing)).rejects.toThrow("Importing");
    expect(await settled(loadPart("game", missing))).toBe("waiting");
  });

  it("never reloads when the reload cannot be remembered", async () => {
    vi.stubGlobal("sessionStorage", undefined);
    await expect(loadPart("game", missing)).rejects.toThrow("Importing");
    expect(updateNow).not.toHaveBeenCalled();
  });
});
