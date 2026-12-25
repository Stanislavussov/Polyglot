import { RUN_TOPICS } from "@polyglot/core/run-phrases";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FIRST_BAG, TRAILS } from "./shop";
import { loadRun, saveRun, TRAIN_TIPS } from "./store";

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
    expect(loadRun()).toMatchObject({ level: null, taught: false, trainTips: TRAIN_TIPS, runs: 0, skipped: [] });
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
