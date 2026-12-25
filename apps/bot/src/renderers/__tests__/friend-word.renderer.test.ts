import { describe, expect, it } from "vitest";
import { renderFriendReactions, renderFriendWords } from "../friend-word.renderer.js";

const word = (original: string, emoji: string | null = null) => ({ original, emoji });

describe("renderFriendWords", () => {
  it("says who sent it and what", () => {
    expect(renderFriendWords("Ann", [word("zámek", "🏰")], "en")).toBe("New word from Ann\n\n🏰 <b>zámek</b>");
    expect(renderFriendWords("Ann", [word("a"), word("b")], "ru")).toBe("Новые слова от Ann\n\n<b>a</b>\n<b>b</b>");
  });

  it("says who reacted, and to what", () => {
    const castle = { original: "zámek", reaction: "❤️" };
    expect(renderFriendReactions("Ann", [castle], "en")).toBe("Reaction from Ann\n\n❤️ <b>zámek</b>");
    expect(renderFriendReactions("Ann", [castle, { original: "most", reaction: "🤯" }], "ru")).toBe(
      "Реакции от Ann\n\n❤️ <b>zámek</b>\n🤯 <b>most</b>",
    );
  });

  it("shows the first five and cuts a long sentence", () => {
    const many = renderFriendWords(
      "Ann",
      ["1", "2", "3", "4", "5", "6"].map((text) => word(text)),
      "en",
    );
    expect(many).toContain("<b>5</b>\n…");
    expect(many).not.toContain("<b>6</b>");
    expect(renderFriendWords("Ann", [word("ž".repeat(500))], "en")).toContain(`<b>${"ž".repeat(120)}…</b>`);
  });

  it("escapes what people typed", () => {
    expect(renderFriendWords("<i>", [word("a < b & c")], "en")).toBe(
      "New word from &lt;i&gt;\n\n<b>a &lt; b &amp; c</b>",
    );
  });
});
