/**
 * Spec — who is reminded to study, and of what:
 * 1. What is left of the day, with the topic of the day; of several languages, the one set out on last.
 * 2. Nobody whose day is done in any language, who studies freely, or who has never set out on a plan.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const learningPlans = vi.hoisted(() => vi.fn());
vi.mock("./learning-path.service.js", () => ({ learningPlans }));

import type { LearningPathDeps } from "./learning-path.service.js";
import { studyReminder } from "./study-reminder.js";

const plan = (...left: string[]) => ({
  tasks: ["review", "words", "learn", "practice"].map((id) => ({ id, done: !left.includes(id) })),
});

function remind(settings: object | null, begun: Record<string, string | null> = { en: "2026-12-25" }) {
  const deps = {
    userRepository: { getSettings: async () => settings && { learningLangs: ["en", "de"], ...settings } },
    learningPathRepository: {
      list: async () => Object.entries(begun).map(([lang, startedOn]) => ({ lang, startedOn })),
    },
  } as unknown as LearningPathDeps;
  return studyReminder(deps, 1, "UTC", new Date("2026-12-26T09:00:00Z"));
}

beforeEach(() => learningPlans.mockResolvedValue(new Map([["en", plan("learn", "practice")]])));

describe("the reminder to study", () => {
  it("names what is left and the topic of the day", async () => {
    expect(await remind({ learningTopics: ["it"] })).toEqual({ tasks: ["learn", "practice"], topic: "it" });
    expect(await remind({})).toEqual({ tasks: ["learn", "practice"], topic: null });
  });

  it("is about the plan set out on last", async () => {
    learningPlans.mockResolvedValue(
      new Map([
        ["en", plan("learn")],
        ["de", plan("words")],
      ]),
    );
    expect(await remind({}, { en: "2026-12-20", de: "2026-12-25" })).toMatchObject({ tasks: ["words"] });
    expect(await remind({}, { en: "2026-12-25", de: null })).toMatchObject({ tasks: ["learn"] });
  });

  it("comes to nobody who has done the day", async () => {
    learningPlans.mockResolvedValue(
      new Map([
        ["en", plan("learn")],
        ["de", plan()],
      ]),
    );
    expect(await remind({})).toBeNull();
  });

  it("comes to nobody without a plan of their own", async () => {
    expect(await remind({ learnsByPath: false })).toBeNull();
    expect(await remind({}, {})).toBeNull();
    expect(await remind({ learnsByPath: true }, {})).not.toBeNull();
    expect(await remind(null)).toBeNull();
    learningPlans.mockResolvedValue(new Map());
    expect(await remind({})).toBeNull();
  });
});
