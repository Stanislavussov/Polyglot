import { RUN_TOPICS } from "@polyglot/core/run-phrases";
import { describe, expect, it } from "vitest";
import { CLOSED, keptIn } from "../../test/client-of";
import { FIRST_BAG, TRAILS } from "../lib/phrase-run/shop";
import type { DeviceStorage } from "./ports";
import { loadRun, remembered, STACK_TIPS, saveRun } from "./run-store";

let kept: Map<string, string>;
let storage: DeviceStorage;
const holding = (value: string | null) => {
  kept = new Map(value === null ? [] : [[KEY, value]]);
  storage = keptIn(kept);
};

const KEY = "polyglot.run";

describe("what the run remembers", () => {
  it("begins untaught, with no level chosen", () => {
    holding(null);
    expect(loadRun(storage)).toMatchObject({ level: null, taught: false, stackTips: STACK_TIPS, runs: 0, skipped: [] });
  });

  it("comes back as it was saved", () => {
    holding(null);
    const settings = {
      ...loadRun(storage),
      level: "C1" as const,
      best: { C1: 9 },
      taught: true,
      skipped: ["idiom" as const],
    };
    saveRun(storage, settings);
    expect(loadRun(storage)).toEqual(settings);
  });

  it("keeps every topic on for a record made before there were topics, and when all were left off", () => {
    holding('{"level":"B2","runs":3}');
    expect(loadRun(storage)).toMatchObject({ level: "B2", runs: 3, skipped: [] });
    holding(JSON.stringify({ skipped: RUN_TOPICS }));
    expect(loadRun(storage).skipped).toEqual([]);
    holding('{"skipped":["idiom","gone"]}');
    expect(loadRun(storage).skipped).toEqual(["idiom"]);
  });

  it("gives a record made before there was a shop its first helpers, and keeps a bag as it is", () => {
    holding('{"runs":3}');
    expect(loadRun(storage)).toMatchObject({ coins: 0, bag: FIRST_BAG, trail: 0 });
    holding('{"coins":70,"bag":{"life":0},"trail":9}');
    expect(loadRun(storage)).toMatchObject({ coins: 70, bag: { ...FIRST_BAG, life: 0 }, trail: TRAILS.length });
  });

  it("has no lives until the learner asks for them, and keeps what an older page saved", () => {
    holding('{"runs":3,"coins":70,"bag":{"life":4},"met":["b1-1","b1-2"]}');
    expect(loadRun(storage)).toMatchObject({
      threeLives: false,
      coins: 70,
      bag: { life: 4 },
      met: ["b1-1", "b1-2"],
      missed: [],
    });
    saveRun(storage, { ...loadRun(storage), threeLives: true });
    expect(loadRun(storage).threeLives).toBe(true);
  });

  it("keeps a missed phrase until it is right the first time in a run, the last missed at the end", () => {
    const after = (missed: readonly string[], id: string, right: boolean) =>
      remembered({ met: ["a", "b", "c"], missed }, id, right);
    expect(after([], "a", false)).toEqual({ met: ["b", "c", "a"], missed: ["a"] });
    expect(after(["a", "b"], "a", false).missed).toEqual(["b", "a"]);
    expect(after(["a", "b"], "a", true).missed).toEqual(["b"]);
    expect(after(["b"], "a", true)).toEqual({ met: ["b", "c", "a"], missed: ["b"] });
  });

  it("starts afresh from a broken record, an unknown level or no storage at all", () => {
    holding("{oops");
    expect(loadRun(storage).level).toBeNull();
    holding('{"level":"A7"}');
    expect(loadRun(storage).level).toBeNull();
    expect(loadRun(CLOSED).runs).toBe(0);
  });
});
