import { describe, expect, it } from "vitest";
import { adaptPause, initialVad, silenceAfterWait, type VadOptions, vadStep } from "./turn-taking";

const options: VadOptions = { pauseMs: 700, threshold: 0.2, minSpeechMs: 200 };

function run(levels: [number, number][]) {
  let state = initialVad();
  const events: [number, string][] = [];
  for (const [at, level] of levels) {
    const step = vadStep(state, level, at, options);
    state = step.state;
    if (step.event) events.push([at, step.event]);
  }
  return events;
}

describe("turn taking", () => {
  it("starts on sustained voice and ends after the pause", () => {
    expect(
      run([
        [0, 0.5],
        [100, 0.5],
        [200, 0.5],
        [300, 0.05],
        [850, 0.05],
        [900, 0.05],
      ]),
    ).toEqual([
      [200, "start"],
      [900, "end"],
    ]);
  });

  it("ignores a click too short to be speech", () => {
    expect(
      run([
        [0, 0.9],
        [80, 0.01],
        [2000, 0.01],
      ]),
    ).toEqual([]);
  });

  it("keeps listening through a pause shorter than the threshold", () => {
    expect(
      run([
        [0, 0.5],
        [250, 0.5],
        [600, 0.05],
        [900, 0.5],
        [1500, 0.05],
      ]),
    ).toEqual([[250, "start"]]);
  });

  it("waits longer after the learner was cut off, and eases back after answered turns", () => {
    expect(adaptPause(700, 700, "wait")).toBe(950);
    expect(adaptPause(1500, 700, "wait")).toBe(1600);
    expect(adaptPause(950, 700, "answered")).toBe(900);
    expect(adaptPause(700, 700, "answered")).toBe(700);
  });
});

describe("silence after the tutor waited", () => {
  it("offers help when the learner is looking for a word or stopped on a connector", () => {
    expect(silenceAfterWait("asking_for_word")).toBe("help");
    expect(silenceAfterWait("trailing_connector")).toBe("help");
  });

  it("offers help when nothing was heard yet, since there is nothing to answer", () => {
    expect(silenceAfterWait("silence")).toBe("help");
  });

  it("answers what was said when the learner went quiet after a hesitation", () => {
    expect(silenceAfterWait("filler")).toBe("answer");
    expect(silenceAfterWait("unfinished_structure")).toBe("answer");
    expect(silenceAfterWait("something new")).toBe("answer");
  });
});
