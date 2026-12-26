/**
 * Spec — the one banner above a page: an invitation holds its turn for the visit, rests for a week after three days without
 * an answer, and how to study is not asked while the first steps, which ask it too, are open.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { keptIn } from "../../test/client-of";
import { createBanner } from "./banner";
import type { FirstStep } from "./first-steps";

const DAY = 24 * 60 * 60 * 1000;
let kept: Map<string, string>;
let steps: FirstStep[];
let due: { route: boolean; install: boolean; push: boolean };

/** A visit: the page is loaded anew. */
const visit = () =>
  createBanner({
    connection: { get: () => ({ offline: false }) } as never,
    firstSteps: { open: () => steps, levelOffered: () => due.route } as never,
    install: { offered: () => due.install } as never,
    learner: { get: () => ({ me: null }) } as never,
    pushes: { get: () => ({ offered: due.push, switched: false }) },
    secondWay: { get: () => ({ offered: false }) } as never,
    storage: keptIn(kept),
    updates: { get: () => ({ ready: false }) } as never,
  });

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-05T10:00:00Z") });
  kept = new Map();
  steps = [];
  due = { route: true, install: true, push: false };
  return () => vi.useRealTimers();
});

describe("the banner", () => {
  it("asks how to study before it offers the app, and one thing a visit", () => {
    const banner = visit();
    expect(banner.invitationOn("translate", "/translate/")).toBe("route");
    banner.shown("route");
    due.route = false;
    expect(banner.on("translate", "/translate/")).toBe("beta");
    expect(visit().on("translate", "/translate/")).toBe("install");
  });

  it("leaves the question to the first steps while they are open, and both to a friend's link", () => {
    steps = [{ id: "setup", done: false }];
    expect(visit().on("translate", "/translate/")).toBe("steps");
    expect(visit().on("friends", "/friends/?invite=w.abc")).toBe("beta");
  });

  it("says no invitation where news stands", () => {
    due.push = true;
    expect(visit().on("translate", "/translate/")).toBe("push");
    expect(visit().invitationOn("translate", "/translate/")).toBeNull();
  });

  it("rests for a week after three days without an answer, but not within the third day's visit", () => {
    for (let day = 0; day < 3; day++) {
      const banner = visit();
      expect(banner.on("translate", "/translate/")).toBe("route");
      banner.shown("route");
      expect(banner.on("translate", "/translate/")).toBe("route");
      vi.setSystemTime(Date.now() + DAY);
    }
    expect(visit().on("translate", "/translate/")).toBe("install");
    vi.setSystemTime(Date.now() + 7 * DAY);
    expect(visit().on("translate", "/translate/")).toBe("route");
  });

  it("keeps for the next visit how high it stood", () => {
    visit().keepHeight("/translate/", 48, true);
    expect(kept.get("bannerHeight:/translate/")).toBe('{"height":48,"line":true}');
  });
});
