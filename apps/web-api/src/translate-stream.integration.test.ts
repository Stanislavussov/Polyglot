/**
 * Spec — the web card shows what is settled while the rest is still coming.
 *
 * 1. With `Accept: application/x-ndjson`, POST /api/translate answers one JSON line per
 *    step: previews (no save token — never saveable), then a `done` line equal in
 *    shape to the plain JSON reply.
 * 2. A finished run that ends in a question is the stream's last line as `error`, with
 *    the same status and body the plain reply carries; no preview shows a card for it.
 * 3. Without the header the reply stays one JSON body (covered by translate.integration.test.ts).
 * 4. The first line is already the answer: a quick call beside the pipeline sends the plain
 *    translation into every one of the learner's languages, with synonyms, and the word's own
 *    synonyms, before the rest of the card exists; the final card's own translation and source
 *    block replace them in the same place.
 */
import { describe, expect, it } from "vitest";
import { arrangeOnboardedTranslator } from "../../bot/src/test-helpers/integration/arrange.js";
import { uniqueTelegramId } from "../../bot/src/test-helpers/integration/id-factory.js";
import { deterministicTranslateAi } from "../../bot/src/test-helpers/integration/translate-ai-mock.js";
import { createWebHarness, WEB_ORIGIN } from "./test-helpers/web-harness.js";

type Line = { type: string; card?: Record<string, unknown>; status?: number; body?: Record<string, unknown> };

async function streamTranslate(web: Awaited<ReturnType<typeof createWebHarness>>, cookie: string, text: string) {
  const res = await web.app.inject({
    method: "POST",
    url: "/api/translate",
    headers: { cookie, accept: "application/x-ndjson", "content-type": "application/json", origin: WEB_ORIGIN },
    payload: { text },
  });
  const lines = res.body
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => JSON.parse(line) as Line);
  return { res, lines };
}

describe("web translate stream", () => {
  it("sends previews first, then the final saveable card", async () => {
    const web = await createWebHarness({ ai: deterministicTranslateAi() });
    const telegramId = uniqueTelegramId();
    await arrangeOnboardedTranslator(telegramId, { nativeLang: "en", learningLangs: ["cs"] });
    const { cookie } = await web.login(telegramId);

    const { res, lines } = await streamTranslate(web, cookie, "hello");

    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toContain("application/x-ndjson");
    expect(res.headers["x-accel-buffering"]).toBe("no");
    const previews = lines.filter((line) => line.type === "preview");
    expect(previews.length).toBeGreaterThan(0);
    for (const preview of previews) expect(preview.card?.saveToken).toBeUndefined();
    expect(previews.at(-1)?.card?.translations).toContainEqual(expect.objectContaining({ lang: "cs", text: "ahoj" }));
    const done = lines.at(-1);
    expect(done?.type).toBe("done");
    expect(done?.card?.saveToken).toEqual(expect.any(String));
    expect(done?.card?.translations).toContainEqual(expect.objectContaining({ lang: "cs", text: "ahoj" }));
  });

  it("opens with the quick answer in every language before the rest of the card", async () => {
    const web = await createWebHarness({ ai: deterministicTranslateAi() });
    const telegramId = uniqueTelegramId();
    await arrangeOnboardedTranslator(telegramId, { nativeLang: "en", learningLangs: ["cs", "de"] });
    const { cookie } = await web.login(telegramId);

    const { lines } = await streamTranslate(web, cookie, "hello");

    const first = lines[0];
    expect(first?.type).toBe("preview");
    expect(first?.card?.translations).toHaveLength(2);
    expect(first?.card?.translations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ lang: "cs", text: "ahoj" }),
        expect.objectContaining({ lang: "de", text: "hello (de)" }),
      ]),
    );
    // The learner's card template decides on synonyms for the quick answer as it does for the final card.
    const done = lines.at(-1);
    const finalCs = (done?.card?.translations as { lang: string; synonyms: string[] }[]).find((t) => t.lang === "cs");
    const quickCs = (first?.card?.translations as { lang: string; synonyms: string[] }[]).find((t) => t.lang === "cs");
    const synonymsOn = (finalCs?.synonyms.length ?? 0) > 0;
    expect(quickCs?.synonyms).toEqual(synonymsOn ? ["čau"] : []);
    const quickSource = first?.card?.sourceUsage as { synonyms: string[]; explanation: string } | null;
    expect(quickSource?.synonyms).toEqual(synonymsOn ? ["howdy"] : []);
    expect(quickSource?.explanation).toBe("");
  });

  it("ends on the same question the plain reply asks, without a preview card", async () => {
    const web = await createWebHarness({
      ai: deterministicTranslateAi({ unrecognizedWord: "helo", suggestedCorrection: "hello" }),
    });
    const telegramId = uniqueTelegramId();
    await arrangeOnboardedTranslator(telegramId, { nativeLang: "en", learningLangs: ["cs"] });
    const { cookie } = await web.login(telegramId);

    const plain = await web.call(cookie, "POST", "/api/translate", { text: "helo" });
    const { lines } = await streamTranslate(web, cookie, "helo");

    const last = lines.at(-1);
    expect(last).toEqual({ type: "error", status: plain.status, body: plain.body });
    for (const line of lines.filter((l) => l.type === "preview")) {
      expect(line.card?.translations).toEqual([]);
    }
  });
});
