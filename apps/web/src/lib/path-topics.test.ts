/**
 * Spec — the learner's topics on the Path:
 * 1. A choice shows at once and is taken back with a message when it could not be stored.
 * 2. Of two quick choices the last one stays.
 * 3. The topic of the day comes first, and another day brings another one.
 * 4. Studying freely, the learner is not followed by them.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ saveTopics: vi.fn() }));
const toast = vi.hoisted(() => vi.fn());
vi.mock("../platform/api", () => ({ api }));
vi.mock("../vue/toast", () => ({ toast }));

import { me } from "../vue/me";
import { chooseTopics, myTopics, topicsFrom } from "./path-topics";
import type { Me } from "./types";

const learner = (learningTopics: string[], learnsByPath = true) =>
  ({ plan: "free", access: { path: "ok" }, learnsByPath, learningTopics }) as unknown as Me;

beforeEach(() => {
  vi.resetAllMocks();
  me.value = learner(["it"]);
});

describe("choosing topics", () => {
  it("shows at once, cleaned as the server keeps them", async () => {
    api.saveTopics.mockResolvedValue(undefined);
    const saved = chooseTopics(["it", "  sea  life "]);
    expect(myTopics.value).toEqual(["it", "sea life"]);
    await saved;
    expect(api.saveTopics).toHaveBeenCalledWith(["it", "sea life"]);
  });

  it("is taken back when it could not be stored", async () => {
    api.saveTopics.mockRejectedValue(new Error("offline"));
    await chooseTopics([]);
    expect(myTopics.value).toEqual(["it"]);
    expect(toast).toHaveBeenCalledTimes(1);
  });

  it("keeps the last of two quick choices", async () => {
    api.saveTopics.mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
    const first = chooseTopics(["it", "sport"]);
    const last = chooseTopics(["it", "sport", "travel"]);
    await Promise.all([first, last]);
    expect(myTopics.value).toEqual(["it", "sport", "travel"]);
    expect(toast).not.toHaveBeenCalled();
  });
});

describe("the topic of the day", () => {
  it("is first and takes turns by the day", () => {
    me.value = learner(["it", "sport"]);
    const today = topicsFrom(new Date(2026, 11, 26));
    expect(today.toSorted()).toEqual(["it", "sport"]);
    expect(topicsFrom(new Date(2026, 11, 27))).toEqual(today.toReversed());
  });

  it("is not there for whoever studies freely", () => {
    me.value = learner(["it"], false);
    expect(topicsFrom()).toEqual([]);
  });
});
