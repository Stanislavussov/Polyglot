import { describe, expect, it, vi } from "vitest";
import { articleText, createPublishedTerms } from "./published-terms.js";

const PAGE = `<html><body><nav>menu</nav><article class="x">
  <h1>Terms</h1><p>We &amp; you,
  <a href="/privacy/" class="l">privacy policy</a>.</p><nav><ol><li><a href="#who">Who</a></li></ol></nav>
  <h2 id="who">Who we are</h2><ul class="y"><li><strong>One:</strong> first</li><li>second &#39;quoted&#39;</li></ul>
</article></body></html>`;

describe("articleText", () => {
  it("keeps the words, lists and links of the article and nothing around it", () => {
    expect(articleText(PAGE)).toBe(
      "Terms\n\nWe & you, privacy policy (https://polyglot.monster/privacy/).\n\n\nWho we are\n\n- One: first\n- second 'quoted'",
    );
  });

  it("refuses a page without an article, so an error page is never sent as the terms", () => {
    expect(() => articleText("<html>Not found</html>")).toThrow("no article");
  });
});

describe("createPublishedTerms", () => {
  it("reads the Czech page for a Czech contract", async () => {
    const http = vi.fn(async () => new Response(PAGE));
    const file = await createPublishedTerms(http).terms("cs");
    expect(http).toHaveBeenCalledWith("https://polyglot.monster/cs/terms/", expect.anything());
    expect(new TextDecoder().decode(file.bytes)).toContain("Who we are");
  });

  it("rejects when the page does not answer", async () => {
    const http = vi.fn(async () => new Response("", { status: 502 }));
    await expect(createPublishedTerms(http).terms("en")).rejects.toThrow("502");
  });
});
