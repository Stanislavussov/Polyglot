import { LEARNER_PLAN_HEADER } from "@polyglot/core/web-release";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Spec — the plan the menus name is the plan the learner has.
 * 1. Until the server has answered, no plan is named: "Free" is not a guess to make about a paying learner.
 * 2. The plan is named as the catalog names it, not by its id.
 * 3. Any answer that names another plan (bought in the bot, in another tab, run out) makes the page ask again, once.
 * 4. A late answer from before the change does not bring the old plan back.
 * 5. A failed question is asked again: after a pause, or as soon as any other answer comes; a failing server is not
 *    asked without end.
 * 6. Where the learner was never asked for (the login page), nothing is asked.
 */
const LABELS: Record<string, string> = { free: "Free", pro: "Pro monster" };
let serverPlan = "free";
let meFails = false;
let meCalls = 0;

const answer = (body: unknown, plan: string, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { [LEARNER_PLAN_HEADER]: plan } });

async function fakeFetch(url: string): Promise<Response> {
  if (!url.startsWith("/api/me?") && url !== "/api/me") return answer({}, serverPlan);
  meCalls += 1;
  if (meFails) return answer({}, serverPlan, 500);
  return answer({ plan: serverPlan, planLabel: LABELS[serverPlan], profile: null }, serverPlan);
}

async function openPage() {
  const store = await import("./me");
  const { request } = await import("../platform/server");
  const { noteServerPlan } = await import("../platform/server-plan");
  return { ...store, request, noteServerPlan };
}

const settled = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.stubGlobal("fetch", vi.fn(fakeFetch));
  serverPlan = "free";
  meFails = false;
  meCalls = 0;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the learner's plan in the menus", () => {
  it("is not named before it is known, then named as in the catalog", async () => {
    serverPlan = "pro";
    const page = await openPage();
    expect(page.planName.value).toBe("");
    await page.loadMe();
    expect(page.planName.value).toBe("Pro monster");
  });

  it("follows a change made elsewhere with the next answer, asking once", async () => {
    const page = await openPage();
    await page.loadMe();
    serverPlan = "pro";
    await Promise.all([page.request("GET", "/plan"), page.request("GET", "/settings")]);
    await settled();
    expect(page.planName.value).toBe("Pro monster");
    expect(meCalls).toBe(2);
    await page.request("GET", "/plan");
    await settled();
    expect(meCalls).toBe(2);
  });

  it("notices a change that falls while the first question is on its way", async () => {
    const page = await openPage();
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    vi.mocked(fetch).mockImplementationOnce(async () => {
      meCalls += 1;
      await held;
      return answer({ plan: "free", planLabel: "Free", profile: null }, "free");
    });
    const first = page.loadMe();
    await settled();
    serverPlan = "pro";
    await page.request("GET", "/plan");
    release();
    await first;
    await settled();
    expect(page.planName.value).toBe("Pro monster");
    expect(meCalls).toBe(2);
  });

  it("keeps the new plan when an answer from before the change comes late", async () => {
    serverPlan = "pro";
    const page = await openPage();
    await page.loadMe();
    page.noteServerPlan(answer({}, "free"));
    await settled();
    expect(page.planName.value).toBe("Pro monster");
    expect(meCalls).toBe(2);
  });

  it("asks again after a failure, by itself or with the next answer", async () => {
    serverPlan = "pro";
    meFails = true;
    const page = await openPage();
    expect(await page.loadMe()).toBeNull();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(meCalls).toBe(2);
    meFails = false;
    await page.request("GET", "/plan");
    await settled();
    expect(page.planName.value).toBe("Pro monster");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(meCalls).toBe(3);
  });

  it("does not ask a failing server without end", async () => {
    meFails = true;
    const page = await openPage();
    await page.loadMe();
    await vi.advanceTimersByTimeAsync(600_000);
    expect(meCalls).toBe(4);
  });

  it("asks nothing on a page that never asked for the learner", async () => {
    const page = await openPage();
    await page.request("GET", "/auth/config");
    await settled();
    expect(meCalls).toBe(0);
  });
});
