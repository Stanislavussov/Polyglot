import { WEB_RELEASE, WEB_RELEASE_HEADER } from "@polyglot/core/web-release";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiError } from "../client/api-error";

const answer = (release: number | null, status = 200) =>
  new Response("{}", { status, headers: release === null ? {} : { [WEB_RELEASE_HEADER]: String(release) } });

describe("an update the learner cannot skip", () => {
  const reload = vi.fn();
  let request: typeof import("./server").request;
  let page: typeof import("./required-update");
  beforeEach(async () => {
    // Once found out, a page stays outdated: every test is a page of its own.
    vi.resetModules();
    ({ request } = await import("./server"));
    page = await import("./required-update");
    reload.mockClear();
    vi.stubGlobal("window", { location: { pathname: "/translate/", search: "", replace: vi.fn(), reload } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["the same release", WEB_RELEASE],
    ["an older server, mid-deploy", WEB_RELEASE - 1],
    ["no release named", null],
  ])("lets the page work with %s", (_case, release) => {
    expect(page.outdatedBy(answer(release))).toBe(false);
  });

  it("closes the page when the server has moved past it", async () => {
    vi.stubGlobal("fetch", async () => answer(WEB_RELEASE + 1));
    await request("GET", "/me");
    expect(page.release.get().required).toBe(true);
  });

  it("reports a refusal as an old page, so an unsent answer is kept and no sign-in is asked for", async () => {
    vi.stubGlobal("fetch", async () => answer(WEB_RELEASE + 1, 401));
    const failure = await request("POST", "/games/answer").catch((error: unknown) => error);
    expect((failure as ApiError).status).toBe(426);
    expect(window.location.replace).not.toHaveBeenCalled();
  });

  it("drops the saved pages when no new worker takes over, and nothing else", async () => {
    const deleted: string[] = [];
    vi.stubGlobal("caches", {
      keys: async () => ["shell-old", "runtime-v1"],
      delete: async (name: string) => deleted.push(name),
    });
    vi.stubGlobal("navigator", { serviceWorker: { getRegistration: async () => ({ update: async () => undefined }) } });
    await page.updateNow();
    expect(deleted).toEqual(["shell-old"]);
    expect(reload).toHaveBeenCalled();
  });

  it("keeps the saved pages with no connection", async () => {
    const update = async () => Promise.reject(new TypeError("offline"));
    vi.stubGlobal("navigator", { serviceWorker: { getRegistration: async () => ({ update }) } });
    await expect(page.updateNow()).rejects.toThrow("offline");
    expect(reload).not.toHaveBeenCalled();
  });
});
