/**
 * Spec — studying by the Path or without it:
 * 1. The choice shows at once: the step is ticked, and without the Path nothing asks for the level test.
 * 2. A choice that could not be stored is taken back with a message.
 * 3. Of two quick choices the last one stays, and the first one's answer does not undo it.
 * 4. The short route is open to everyone, so without the Ascent nobody studies by a plan before they chose one, and the
 *    page bears the route's name.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ choosePath: vi.fn(), me: vi.fn() }));
const toast = vi.hoisted(() => vi.fn());
vi.mock("./api", () => ({ api }));
vi.mock("./toast", () => ({ toast }));

import { me } from "./me-store";
import { choosePath, followsPath, hasPlan, pageTitle } from "./path-choice";
import type { Me } from "./types";

const learner = (learnsByPath: boolean | null, path = "ok", shortRoute = "ok") =>
  ({
    plan: "free",
    profile: null,
    access: { path, shortRoute },
    learnsByPath,
    offersLevelTest: true,
    firstSteps: { setupDone: true, picked: false, levelTested: false, planBegun: learnsByPath !== null },
  }) as unknown as Me;

beforeEach(() => {
  vi.resetAllMocks();
  me.value = learner(null);
});

describe("the choice of the Path", () => {
  it.each([
    [null, "ok", "ok", true, true, "web.learn.hub.path.title"],
    [null, "off", "ok", true, false, "web.short.title"],
    [true, "off", "ok", true, true, "web.short.title"],
    [false, "off", "ok", true, false, "web.short.title"],
    [true, "off", "off", false, false, "web.short.title"],
  ])("chosen %s, Ascent %s, short route %s", (chosen, path, shortRoute, open, follows, title) => {
    me.value = learner(chosen, path, shortRoute);
    expect([hasPlan.value, followsPath.value, pageTitle("path")]).toEqual([open, follows, title]);
  });

  it("shows at once, and without the Path no level is asked", async () => {
    api.choosePath.mockResolvedValue(undefined);
    api.me.mockResolvedValue(learner(false));
    expect(followsPath.value).toBe(true);
    const saved = choosePath(false);
    expect(followsPath.value).toBe(false);
    expect(me.value).toMatchObject({ offersLevelTest: false, firstSteps: { planBegun: true, levelTested: null } });
    await saved;
    expect(api.choosePath).toHaveBeenCalledWith(false);
  });

  it("is taken back when it could not be stored", async () => {
    api.choosePath.mockRejectedValue(new Error("offline"));
    await choosePath(false);
    expect(me.value).toMatchObject(learner(null));
    expect(toast).toHaveBeenCalledTimes(1);
  });

  it("keeps the last of two quick choices", async () => {
    api.choosePath.mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
    api.me.mockResolvedValue(learner(true));
    const first = choosePath(false);
    const last = choosePath(true);
    await first;
    expect(followsPath.value).toBe(true);
    await last;
    expect(followsPath.value).toBe(true);
    expect(api.choosePath.mock.calls).toEqual([[false], [true]]);
    expect(toast).not.toHaveBeenCalled();
  });
});
