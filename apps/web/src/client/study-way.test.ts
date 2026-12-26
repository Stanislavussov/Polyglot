/**
 * Spec — how the learner studies:
 * 1. A choice shows at once: the step is ticked, and without the Path nothing asks for the level test.
 * 2. A choice that could not be stored is taken back with a message.
 * 3. Of two quick choices the last one stays, and the first one's answer does not undo it.
 * 4. The topic of the day comes first, and another day brings another one. Studying freely, the learner is not followed
 *    by topics.
 * 5. The short route is open to everyone, so without the Ascent nobody studies by a plan before they chose one, and the
 *    page bears the route's name.
 * 6. That a short route was chosen is kept for the day, until its length is chosen too.
 */
import type { FeatureState } from "@polyglot/core/paid-features";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Me } from "../lib/types";
import { createStudyWay, type StudyWay } from "./study-way";

const api = { choosePath: vi.fn(), saveTopics: vi.fn() };
const toasts = { done: vi.fn() };
const refresh = vi.fn();
let me: Me | null;
let way: StudyWay;
let access: Record<string, FeatureState>;
let kept: unknown;

const learner = (over: Partial<Me> = {}) =>
  ({
    learnsByPath: null,
    offersLevelTest: true,
    learningTopics: ["it"],
    firstSteps: { setupDone: true, picked: false, levelTested: false, planBegun: false },
    ...over,
  }) as Me;

beforeEach(() => {
  vi.resetAllMocks();
  me = learner();
  access = { path: "ok", shortRoute: "ok" };
  kept = null;
  way = createStudyWay({
    api,
    toasts,
    access: { of: (id) => access[id ?? ""] ?? "off" },
    language: { t: (key) => key },
    today: {
      read: <T>() => kept as T | null,
      write: (_, value) => {
        kept = value;
      },
    },
    learner: {
      refresh,
      get: () => ({ me }),
      change: (now) => {
        me = now;
      },
    },
  });
});

describe("the choice of the Path", () => {
  it.each([
    [null, "ok", "ok", true, true, "web.learn.hub.path.title"],
    [null, "off", "ok", true, false, "web.short.title"],
    [true, "off", "ok", true, true, "web.short.title"],
    [false, "off", "ok", true, false, "web.short.title"],
    [true, "off", "off", false, false, "web.short.title"],
  ] as const)("chosen %s, Ascent %s, short route %s", (learnsByPath, path, shortRoute, open, follows, title) => {
    me = learner({ learnsByPath });
    access = { path, shortRoute };
    expect([way.hasPlan(), way.followsPath(), way.pageTitle("path")]).toEqual([open, follows, title]);
  });

  it("remembers a short route begun until its length is chosen", () => {
    expect(way.shortBegun()).toBe(false);
    way.keepShort(true);
    expect(way.shortBegun()).toBe(true);
    way.keepShort(false);
    expect(way.shortBegun()).toBe(false);
  });

  it("shows at once, and without the Path no level is asked", async () => {
    expect(way.followsPath()).toBe(true);
    const saved = way.choosePath(false);
    expect(way.followsPath()).toBe(false);
    expect(me).toMatchObject({ offersLevelTest: false, firstSteps: { planBegun: true, levelTested: null } });
    await saved;
    expect(api.choosePath).toHaveBeenCalledWith(false);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("is taken back when it could not be stored", async () => {
    api.choosePath.mockRejectedValue(new Error("offline"));
    await way.choosePath(false);
    expect(me).toEqual(learner());
    expect(toasts.done).toHaveBeenCalledTimes(1);
  });

  it("keeps the last of two quick choices", async () => {
    api.choosePath.mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
    const first = way.choosePath(false);
    const last = way.choosePath(true);
    await first;
    expect(way.followsPath()).toBe(true);
    await last;
    expect(way.followsPath()).toBe(true);
    expect(api.choosePath.mock.calls).toEqual([[false], [true]]);
    expect(toasts.done).not.toHaveBeenCalled();
  });
});

describe("choosing topics", () => {
  it("shows at once, cleaned as the server keeps them", async () => {
    const saved = way.chooseTopics(["it", "  sea  life "]);
    expect(way.topics()).toEqual(["it", "sea life"]);
    await saved;
    expect(api.saveTopics).toHaveBeenCalledWith(["it", "sea life"]);
  });

  it("is taken back when it could not be stored", async () => {
    api.saveTopics.mockRejectedValue(new Error("offline"));
    await way.chooseTopics([]);
    expect(way.topics()).toEqual(["it"]);
    expect(toasts.done).toHaveBeenCalledTimes(1);
  });

  it("keeps the last of two quick choices", async () => {
    api.saveTopics.mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
    await Promise.all([way.chooseTopics(["it", "sport"]), way.chooseTopics(["it", "sport", "travel"])]);
    expect(way.topics()).toEqual(["it", "sport", "travel"]);
    expect(toasts.done).not.toHaveBeenCalled();
  });
});

describe("the topic of the day", () => {
  it("is first and takes turns by the day", () => {
    me = learner({ learningTopics: ["it", "sport"] });
    const today = way.topicsFrom(new Date(2026, 11, 26));
    expect(today.toSorted()).toEqual(["it", "sport"]);
    expect(way.topicsFrom(new Date(2026, 11, 27))).toEqual(today.toReversed());
  });

  it("is not there for whoever studies freely", () => {
    me = learner({ learnsByPath: false });
    expect(way.topicsFrom()).toEqual([]);
  });
});
