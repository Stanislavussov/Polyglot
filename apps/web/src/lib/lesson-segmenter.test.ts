import { describe, expect, it } from "vitest";
import { createSegmenter, SEGMENT_MAX_MS, SEGMENT_PAUSE_MS } from "./lesson-segmenter";

const SLICE_MS = 100;

/** Feeds `ms` of sound at one loudness and returns every phrase that came out. */
function feed(segmenter: ReturnType<typeof createSegmenter>, clock: { now: number }, level: number, ms: number) {
  const out = [];
  for (let t = 0; t < ms; t += SLICE_MS) {
    const phrase = segmenter.push(new Float32Array([level]), level, clock.now);
    clock.now += SLICE_MS;
    if (phrase) out.push(phrase);
  }
  return out;
}

describe("lesson segmenter", () => {
  it("cuts a phrase at a pause and tells where in the lesson it started, with the first syllable kept", () => {
    const clock = { now: 0 };
    const segmenter = createSegmenter();
    expect(feed(segmenter, clock, 0, 5000)).toEqual([]);
    expect(feed(segmenter, clock, 0.6, 2000)).toEqual([]);
    const [phrase] = feed(segmenter, clock, 0, SEGMENT_PAUSE_MS + 200);

    expect(phrase).toBeDefined();
    // Speech began at 5 s; a little of the quiet before it rides along.
    expect(phrase?.startMs).toBeLessThan(5000);
    expect(phrase?.startMs).toBeGreaterThan(4500);
    expect(phrase?.slices.length).toBeGreaterThanOrEqual(20);
  });

  it("sends nothing for a lesson's silence or a single click", () => {
    const clock = { now: 0 };
    const segmenter = createSegmenter();
    expect(feed(segmenter, clock, 0, 60_000)).toEqual([]);
    expect(feed(segmenter, clock, 0.9, 100)).toEqual([]);
    expect(feed(segmenter, clock, 0, 5000)).toEqual([]);
  });

  it("keeps a short pause for breath inside one phrase", () => {
    const clock = { now: 0 };
    const segmenter = createSegmenter();
    feed(segmenter, clock, 0.6, 2000);
    feed(segmenter, clock, 0, SEGMENT_PAUSE_MS - 300);
    feed(segmenter, clock, 0.6, 2000);
    const out = feed(segmenter, clock, 0, SEGMENT_PAUSE_MS + 200);
    expect(out).toHaveLength(1);
  });

  it("cuts a long monologue into pieces the transcriber accepts, without losing any of it", () => {
    const clock = { now: 0 };
    const segmenter = createSegmenter();
    const pieces = [...feed(segmenter, clock, 0.6, 70_000), ...feed(segmenter, clock, 0, 2000)];

    expect(pieces.length).toBe(3);
    for (const piece of pieces) expect(piece.durationMs).toBeLessThanOrEqual(SEGMENT_MAX_MS);
    expect(pieces[1]?.startMs).toBe((pieces[0]?.startMs ?? 0) + (pieces[0]?.durationMs ?? 0));
  });

  it("hands over what is left when the recording stops mid-sentence", () => {
    const clock = { now: 0 };
    const segmenter = createSegmenter();
    feed(segmenter, clock, 0.6, 1500);
    expect(segmenter.flush(clock.now)).toMatchObject({ startMs: expect.any(Number) });
    expect(segmenter.flush(clock.now)).toBeNull();
  });
});
