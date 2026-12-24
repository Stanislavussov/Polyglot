import { describe, expect, it } from "vitest";
import {
  adaptPatience,
  holdMs,
  initialVad,
  interruptThreshold,
  noiseFloor,
  type VadOptions,
  vadStep,
  voiceThreshold,
} from "./turn-taking";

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

  it("leaves more silence after a sentence that may go on, and more for a learner who was cut off", () => {
    expect(holdMs(true, 0)).toBeGreaterThan(holdMs(false, 0) + 500);
    const patience = adaptPatience(0, "tooEarly");
    expect(holdMs(false, patience)).toBeGreaterThan(holdMs(false, 0));
    expect(adaptPatience(patience, "answered")).toBeLessThan(patience);
    expect(adaptPatience(0, "answered")).toBe(0);
    const most = Array.from({ length: 20 }).reduce<number>((ms) => adaptPatience(ms, "tooEarly"), 0);
    expect(holdMs(true, most)).toBeLessThanOrEqual(3000);
  });

  it("raises the bar in a steadily noisy room, but not for speech with gaps in it", () => {
    let room = 0;
    for (let ms = 0; ms < 10_000; ms += 50) room = noiseFloor(room, 0.25, 50);
    expect(voiceThreshold(room)).toBeGreaterThan(0.25);

    let speech = 0;
    for (let ms = 0; ms < 10_000; ms += 50) speech = noiseFloor(speech, ms % 1000 < 100 ? 0.03 : 0.5, 50);
    expect(voiceThreshold(speech)).toBe(0.2);
  });

  it("asks for a louder voice over the tutor, and louder still after false alarms", () => {
    expect(interruptThreshold(0, 0)).toBeGreaterThan(voiceThreshold(0));
    expect(interruptThreshold(0, 0.1)).toBeGreaterThan(interruptThreshold(0, 0));
    expect(interruptThreshold(1, 1)).toBeLessThan(1);
  });
});
