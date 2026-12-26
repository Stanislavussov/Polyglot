import { describe, expect, it } from "vitest";
import { canShareAudio } from "./lesson-capture";

const getDisplayMedia = () => undefined;

describe("canShareAudio", () => {
  it("offers the teacher's own track in Chrome or Edge on a computer", () => {
    const nav = {
      mediaDevices: { getDisplayMedia },
      userAgentData: { mobile: false, brands: [{ brand: "Chromium" }] },
    };
    expect(canShareAudio(nav)).toBe(true);
  });

  it("offers only the microphone where a share would come without sound", () => {
    // Firefox and Safari share the picture but not the sound, and say nothing about it.
    expect(canShareAudio({ mediaDevices: { getDisplayMedia } })).toBe(false);
    // Phones cannot share another app at all.
    expect(canShareAudio({ mediaDevices: {}, userAgentData: { mobile: true } })).toBe(false);
    expect(canShareAudio({ mediaDevices: { getDisplayMedia }, userAgentData: { mobile: true } })).toBe(false);
  });
});
