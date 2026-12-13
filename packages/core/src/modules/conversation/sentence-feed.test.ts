/**
 * Spec — voicing a reply while it is still being written.
 * 1. A sentence is handed over as soon as the text after it begins, never mid-sentence.
 * 2. However the text arrives, the sentences are exactly those of the finished reply.
 * 3. A tiny exclamation waits for the sentence after it, as in a finished reply.
 */
import { describe, expect, it } from "vitest";
import { createSentenceFeed } from "./sentence-feed.js";
import { splitSentences } from "./speech-text.js";

const REPLY = "Oh! You went to the cinema with your sister. That sounds fun… What did you watch? Tell me more";

function feedIn(pieces: string[]): { early: string[]; all: string[] } {
  const feed = createSentenceFeed();
  let soFar = "";
  const all: string[] = [];
  for (const piece of pieces) {
    soFar += piece;
    all.push(...feed.take(soFar));
  }
  const early = [...all];
  all.push(...feed.finish(soFar));
  return { early, all };
}

describe("sentence feed", () => {
  it("hands over a sentence once the next one has begun", () => {
    const feed = createSentenceFeed();
    expect(feed.take("Oh, you went to the cinema")).toEqual([]);
    expect(feed.take("Oh, you went to the cinema!")).toEqual([]);
    expect(feed.take("Oh, you went to the cinema! What")).toEqual(["Oh, you went to the cinema!"]);
    expect(feed.finish("Oh, you went to the cinema! What did you watch?")).toEqual(["What did you watch?"]);
  });

  it.each([
    1, 3, 7, 200,
  ])("gives the sentences of the finished reply when it arrives %i characters at a time", (size) => {
    const pieces = REPLY.match(new RegExp(`[\\s\\S]{1,${size}}`, "g")) ?? [];
    expect(feedIn(pieces).all).toEqual(splitSentences(REPLY));
  });

  it("voices the first sentence before the reply is finished", () => {
    const pieces = REPLY.match(/[\s\S]{1,5}/g) ?? [];
    expect(feedIn(pieces).early[0]).toBe("Oh! You went to the cinema with your sister.");
  });

  it("starts over when the text is replaced before anything was handed over", () => {
    const feed = createSentenceFeed();
    feed.take("Well, I");
    expect(feed.take("Nice to hear that. And")).toEqual(["Nice to hear that."]);
    expect(feed.replaced()).toBe(false);
  });

  it("stops, rather than speak two replies, when the text is replaced after a sentence went out", () => {
    const feed = createSentenceFeed();
    expect(feed.take("Nice to hear that. And")).toHaveLength(1);
    expect(feed.take("Something else entirely. Really")).toEqual([]);
    expect(feed.replaced()).toBe(true);
    expect(feed.finish("Something else entirely. Really?")).toEqual([]);
  });
});
