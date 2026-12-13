/**
 * Spec — the tutor's voice and tone a learner picks before a talk.
 * 1. A remembered pick is used only while it is still offered; otherwise the default.
 * 2. A remembered tone that is not one of ours is the learner's own words.
 * 3. A voice is shown as a name.
 */
import { describe, expect, it } from "vitest";
import { ownTone, pickOffered, voiceName } from "./talk-choices";

describe("talk choices", () => {
  it("keeps a remembered pick that is still offered", () => {
    expect(pickOffered("george", ["sarah", "george"], "sarah")).toBe("george");
    expect(pickOffered("street", ["formal", "street"], null)).toBe("street");
  });

  it("falls back when the pick is gone or was never made", () => {
    expect(pickOffered("rachel", ["sarah", "george"], "sarah")).toBe("sarah");
    expect(pickOffered(null, ["formal"], null)).toBeNull();
  });

  it("tells a tone the learner wrote from one of ours", () => {
    expect(ownTone("like a pirate", ["formal", "street"])).toBe("like a pirate");
    expect(ownTone("street", ["formal", "street"])).toBe("");
    expect(ownTone(null, ["formal"])).toBe("");
  });

  it("shows a voice as a name", () => {
    expect(voiceName("sarah")).toBe("Sarah");
  });
});
