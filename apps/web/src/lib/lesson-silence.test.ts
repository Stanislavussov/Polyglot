import { describe, expect, it } from "vitest";
import { FIRST_SOUND_MS, QUIET_MS, silenceWarnings } from "./lesson-silence";

const S = 1000;

describe("silenceWarnings", () => {
  it("stays calm in the first seconds, before anyone had time to speak", () => {
    expect(silenceWarnings({ startedAt: 0, now: FIRST_SOUND_MS - S, tracks: { teacher: {}, me: {} } })).toEqual({});
  });

  it("warns about each side that made no sound at all in the first half minute", () => {
    const tracks = { teacher: { lastHeardAt: 5 * S }, me: {} };
    expect(silenceWarnings({ startedAt: 0, now: FIRST_SOUND_MS, tracks })).toEqual({ me: "never" });
  });

  it("clears the warning the moment that side is heard", () => {
    const tracks = { teacher: { lastHeardAt: 5 * S }, me: { lastHeardAt: 40 * S } };
    expect(silenceWarnings({ startedAt: 0, now: 41 * S, tracks })).toEqual({});
  });

  it("warns when a side has gone quiet for long while the other one kept talking", () => {
    const tracks = { teacher: { lastHeardAt: 10 * S }, me: { lastHeardAt: 10 * S + QUIET_MS } };
    expect(silenceWarnings({ startedAt: 0, now: 10 * S + QUIET_MS, tracks })).toEqual({ teacher: "quiet" });
  });

  it("reads both sides falling silent as a pause in the lesson, not a broken track", () => {
    const tracks = { teacher: { lastHeardAt: 60 * S }, me: { lastHeardAt: 61 * S } };
    expect(silenceWarnings({ startedAt: 0, now: 61 * S + QUIET_MS * 2, tracks })).toEqual({});
  });

  it("warns at once when sharing stopped or the microphone was unplugged", () => {
    const tracks = { teacher: { lastHeardAt: 5 * S, ended: true }, me: { lastHeardAt: 6 * S } };
    expect(silenceWarnings({ startedAt: 0, now: 7 * S, tracks })).toEqual({ teacher: "ended" });
  });

  it("warns about a lone room microphone that hears nothing for long", () => {
    expect(silenceWarnings({ startedAt: 0, now: FIRST_SOUND_MS, tracks: { room: {} } })).toEqual({ room: "never" });
    const quiet = { room: { lastHeardAt: 10 * S } };
    expect(silenceWarnings({ startedAt: 0, now: 10 * S + QUIET_MS, tracks: quiet })).toEqual({});
    expect(silenceWarnings({ startedAt: 0, now: 10 * S + QUIET_MS * 2, tracks: quiet })).toEqual({ room: "quiet" });
  });
});
