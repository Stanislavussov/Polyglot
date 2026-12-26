import { RUN_TOPICS } from "@polyglot/core/run-phrases";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FIRST_BAG, TRAILS } from "./shop";
import { loadRun, remembered, STACK_TIPS, saveRun } from "./store";

function storage(value: string | null) {
  const kept = { value };
  vi.stubGlobal("localStorage", {
    getItem: () => kept.value,
    setItem: (_: string, next: string) => {
      kept.value = next;
    },
  });
}

afterEach(() => vi.unstubAllGlobals());

describe("what the run remembers", () => {
  it("begins untaught, with no level chosen", () => {
    storage(null);
    expect(loadRun()).toMatchObject({ level: null, taught: false, stackTips: STACK_TIPS, runs: 0, skipped: [] });
  });

  it("comes back as it was saved", () => {
    storage(null);
    const settings = { ...loadRun(), level: "C1" as const, best: { C1: 9 }, taught: true, skipped: ["idiom" as const] };
    saveRun(settings);
    expect(loadRun()).toEqual(settings);
  });

  it("keeps every topic on for a record made before there were topics, and when all were left off", () => {
    storage('{"level":"B2","runs":3}');
    expect(loadRun()).toMatchObject({ level: "B2", runs: 3, skipped: [] });
    storage(JSON.stringify({ skipped: RUN_TOPICS }));
    expect(loadRun().skipped).toEqual([]);
    storage('{"skipped":["idiom","gone"]}');
    expect(loadRun().skipped).toEqual(["idiom"]);
  });

  it("gives a record made before there was a shop its first helpers, and keeps a bag as it is", () => {
    storage('{"runs":3}');
    expect(loadRun()).toMatchObject({ coins: 0, bag: FIRST_BAG, trail: 0 });
    storage('{"coins":70,"bag":{"life":0},"trail":9}');
    expect(loadRun()).toMatchObject({ coins: 70, bag: { ...FIRST_BAG, life: 0 }, trail: TRAILS.length });
  });

  it("has no lives until the learner asks for them, and keeps what an older page saved", () => {
    storage('{"runs":3,"coins":70,"bag":{"life":4},"met":["b1-1","b1-2"]}');
    expect(loadRun()).toMatchObject({
      threeLives: false,
      coins: 70,
      bag: { life: 4 },
      met: ["b1-1", "b1-2"],
      missed: [],
    });
    saveRun({ ...loadRun(), threeLives: true });
    expect(loadRun().threeLives).toBe(true);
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
    storage("{oops");
    expect(loadRun().level).toBeNull();
    storage('{"level":"A7"}');
    expect(loadRun().level).toBeNull();
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
    });
    expect(loadRun().runs).toBe(0);
  });
});
