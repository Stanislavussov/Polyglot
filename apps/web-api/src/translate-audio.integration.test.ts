/**
 * A word translated on the web speaks before it is saved, as the bot's card does: every
 * language the learner does not already speak gets a speaker, and each speaker says
 * exactly the text the server put on the card — never text the browser sends.
 */
import { describe, expect, it, vi } from "vitest";
import { arrangeOnboardedTranslator } from "../../bot/src/test-helpers/integration/arrange.js";
import { uniqueTelegramId } from "../../bot/src/test-helpers/integration/id-factory.js";
import { deterministicTranslateAi } from "../../bot/src/test-helpers/integration/translate-ai-mock.js";
import { createWebHarness, WEB_ORIGIN } from "./test-helpers/web-harness.js";

const AUDIO = new Uint8Array([0x49, 0x44, 0x33, 0x04]);
let ttsModelSeq = 0;

type Card = { saveToken: string | null; audio: { access: string; speakers: Record<string, string> } };

/** An English speaker learning Czech translates "hello": only the Czech "ahoj" is theirs to hear. */
async function arrangeTranslator(plan: string, tts: { enabled: boolean; maxChars?: number } = { enabled: true }) {
  ttsModelSeq += 1;
  const config = { modelId: `test/web-tr-tts-${process.pid}-${ttsModelSeq}`, voice: "eve", maxChars: 200, ...tts };
  const generateSpeech = vi.fn().mockResolvedValue({ bytes: AUDIO, generationId: "gen-web-tr-tts" });
  const web = await createWebHarness({
    ai: { ...deterministicTranslateAi(), generateSpeech },
    settings: { getTtsConfig: vi.fn().mockResolvedValue(config) },
  });
  const telegramId = uniqueTelegramId();
  await arrangeOnboardedTranslator(telegramId, { plan, nativeLang: "en", learningLangs: ["cs"] });
  const { cookie } = await web.login(telegramId);
  const card = (await web.call(cookie, "POST", "/api/translate", { text: "hello" })).body as Card;
  return { web, cookie, card, generateSpeech };
}

describe("web translate card voice-over", () => {
  it("speaks the unsaved card's learning-language word, never the native one, and pays for it once", async () => {
    const { web, cookie, card, generateSpeech } = await arrangeTranslator("pro");

    expect(card.audio.access).toBe("ok");
    expect(Object.keys(card.audio.speakers)).toEqual(["cs"]);

    const play = () =>
      web.app.inject({
        method: "POST",
        url: "/api/translate/audio",
        headers: { cookie, origin: WEB_ORIGIN },
        payload: { token: card.audio.speakers.cs },
      });
    const played = await play();
    expect(played.statusCode).toBe(200);
    expect(played.headers["content-type"]).toBe("audio/mpeg");
    expect(new Uint8Array(played.rawPayload)).toEqual(AUDIO);
    expect(generateSpeech).toHaveBeenCalledWith(expect.objectContaining({ text: "ahoj" }));

    // A replay is served from memory: synthesis is paid for once.
    await play();
    expect(generateSpeech).toHaveBeenCalledTimes(1);
  });

  it("refuses a speaker token of another learner, and a save token in its place", async () => {
    const { web, card, generateSpeech } = await arrangeTranslator("pro");
    const other = uniqueTelegramId();
    await arrangeOnboardedTranslator(other, { plan: "pro", nativeLang: "en", learningLangs: ["cs"] });
    const otherSession = await web.login(other);

    expect(
      await web.call(otherSession.cookie, "POST", "/api/translate/audio", { token: card.audio.speakers.cs }),
    ).toMatchObject({
      status: 403,
      body: { code: "invalid_token" },
    });
    expect(
      await web.call(otherSession.cookie, "POST", "/api/translate/audio", { token: card.saveToken }),
    ).toMatchObject({
      status: 403,
    });
    expect(generateSpeech).not.toHaveBeenCalled();
  });

  it("shows Free the locked speaker and never calls the speech model", async () => {
    const { web, cookie, card, generateSpeech } = await arrangeTranslator("free");

    expect(card.audio.access).toBe("locked");
    expect(Object.keys(card.audio.speakers)).toEqual(["cs"]);
    expect(await web.call(cookie, "POST", "/api/translate/audio", { token: card.audio.speakers.cs })).toMatchObject({
      status: 403,
      body: { code: "locked" },
    });
    expect(generateSpeech).not.toHaveBeenCalled();
  });

  it("offers no speaker when voice-over is off, or where the text is too long to speak", async () => {
    const off = await arrangeTranslator("pro", { enabled: false });
    expect(off.card.audio).toEqual({ access: "off", speakers: {} });

    const short = await arrangeTranslator("pro", { enabled: true, maxChars: 3 });
    expect(short.card.audio).toEqual({ access: "ok", speakers: {} });
  });
});
