/**
 * Spec — the first visit on the website: languages, level, two short games, the end. The games' own rules are tested in
 * packages/core.
 *
 * 1. A new account opens with the device's language as the native one, already saved; one the learner chose is never
 *    guessed over.
 * 2. The level is asked for each language in turn; only then are the words dealt, by those levels.
 * 3. Fed all the words, the monster makes way for spelling them; the last one spelled ends the steps.
 * 4. Every word met is kept by itself and shown as kept at once; one the server refused offers to be saved again, and
 *    any can be taken out.
 * 5. A game can be skipped, a step taken back; an answer that comes after that moves nobody.
 * 6. No words to play, or a reload after the end: the end opens, and completing is asked for once.
 * 7. A friend's guest gets in with the languages alone, the word's own language picked for them.
 * 8. The end leads to the games, or where the learner was going. Buying asks for the price that was shown; when that is
 *    over, the offer goes away and says so.
 */
import { createFeedSession, type FeedItem } from "@polyglot/core/word-feed";
import { createSnakeSession } from "@polyglot/core/word-snake";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick } from "vue";
import { ApiError } from "./api";
import { settings } from "./settings-store";
import type { Settings, WelcomeEnding } from "./types";

const server = vi.hoisted(() => ({
  onboarding: vi.fn(),
  onboardingStep: vi.fn(),
  firstWords: vi.fn(),
  saveFirstWord: vi.fn(),
  completeOnboarding: vi.fn(),
  openFriendInvite: vi.fn(),
  updateSettings: vi.fn(),
  checkout: vi.fn(),
  removeEntry: vi.fn(),
  restoreEntry: vi.fn(),
  me: vi.fn(),
}));
vi.mock("./api", async (original) => ({ ...(await original<typeof import("./api")>()), api: server }));
const voice = vi.hoisted(() => ({ unlock: vi.fn(), prepare: vi.fn(), say: vi.fn(), stop: vi.fn() }));
vi.mock("./game-voice", () => ({ useGameVoice: () => voice }));
// The page's language is set on it.
vi.stubGlobal("document", { documentElement: {} });
vi.mock("./haptics", () => ({ haptic: () => undefined }));

const { useWelcome } = await import("./use-welcome");

const word = (answer: string, clue: string): FeedItem => ({
  entryId: null,
  starterId: answer,
  answer,
  clue,
  lang: "de",
  due: false,
  options: [
    { text: answer, meaning: clue, lang: "de" },
    { text: "Baum", meaning: "дерево", lang: "de" },
  ],
  right: 0,
});
const items = [word("Hund", "собака"), word("Brot", "хлеб")];
const firstWords = () => ({
  words: {
    feed: { ...createFeedSession(items), goal: items.length },
    snake: createSnakeSession({
      seed: "test",
      languageCode: "de",
      level: "A1",
      items: [{ entryId: null, starterId: "Hund", answer: "Hund", clue: "собака", kind: "word", lang: "de" }],
    }),
  },
  audio: "ok",
});
const offer = {
  plan: "pro",
  label: "Pro",
  firstMonthCents: 500,
  fullPriceCents: 1000,
  endsAt: "2026-12-27T00:00:00Z",
  features: [],
  renews: true,
};
const END: WelcomeEnding = { trial: { days: 7, words: 100, extraDays: 3 }, offer };

const scopes: ReturnType<typeof effectScope>[] = [];
const leave = vi.fn();

async function visit(search = "", deviceLangs: string[] = ["ru-RU"]) {
  const scope = effectScope();
  scopes.push(scope);
  const welcome = scope.run(() => useWelcome({ search, deviceLangs, leave }));
  if (!welcome) throw new Error("no scope");
  await welcome.start();
  await settle();
  return welcome;
}
const settle = () => vi.advanceTimersByTimeAsync(0);

type Visit = Awaited<ReturnType<typeof visit>>;

async function toGames(welcome: Visit): Promise<void> {
  welcome.toggle("de");
  await welcome.saveLanguages();
  welcome.pickLevel("A1");
  await settle();
}

/** The whole word, letter by letter, along the path the engine laid it on. */
function spell(welcome: Visit): void {
  const path = welcome.words.snake.value?.board?.path ?? [];
  for (const cell of path) welcome.words.act({ type: "tap", cell });
}

beforeEach(() => {
  vi.useFakeTimers();
  settings.value = {
    nativeLang: "en",
    interfaceLang: "en",
    learningLangs: [],
    levels: {},
    interfaceLanguages: ["en", "ru"],
    languages: ["en", "ru", "de", "cs"].map((code) => ({ code, name: code })),
  } as unknown as Settings;
  server.updateSettings.mockImplementation(async (patch) => ({ ...settings.value, ...patch }));
  server.onboarding.mockResolvedValue({ onboarded: false, step: 0 });
  server.onboardingStep.mockResolvedValue(undefined);
  server.firstWords.mockImplementation(async () => firstWords());
  server.saveFirstWord.mockImplementation(async (id: string) => ({ entryId: id === "Hund" ? 1 : 2 }));
  server.completeOnboarding.mockResolvedValue(END);
  server.me.mockResolvedValue({});
  server.removeEntry.mockResolvedValue(undefined);
});
afterEach(() => {
  for (const scope of scopes.splice(0)) scope.stop();
  vi.useRealTimers();
  vi.resetAllMocks();
});

describe("the languages", () => {
  it("opens a new account in the language of the device, already saved", async () => {
    const welcome = await visit();
    expect(welcome.native.value).toBe("ru");
    expect(server.updateSettings).toHaveBeenCalledWith(
      expect.objectContaining({ nativeLang: "ru", interfaceLang: "ru" }),
    );
    expect(server.onboardingStep).toHaveBeenCalledWith("languages");
    expect(welcome.learnable.value.map(({ code }) => code)).not.toContain("ru");
  });

  it("leaves the choice open when it knows none of the device's languages", async () => {
    const welcome = await visit("", ["ja-JP"]);
    expect(welcome.native.value).toBeUndefined();
    expect(server.updateSettings).not.toHaveBeenCalled();
  });

  it("never guesses over a language that was already saved", async () => {
    server.onboarding.mockResolvedValue({ onboarded: false, step: 2 });
    const welcome = await visit();
    expect(welcome.native.value).toBe("en");
    expect(server.updateSettings).not.toHaveBeenCalled();
  });

  it("drops a studied language that turns out to be the native one", async () => {
    const welcome = await visit();
    welcome.toggle("de");
    welcome.pickNative("de");
    expect(welcome.learning.value).toEqual([]);
  });

  it("stays on the step and says so when the languages were not saved", async () => {
    const welcome = await visit();
    welcome.toggle("de");
    server.updateSettings.mockRejectedValueOnce(new Error("offline"));
    await welcome.saveLanguages();
    expect(welcome.failed.value).toBe(true);
    expect(welcome.step.value).toBe("languages");
  });
});

describe("the level", () => {
  it("is asked for each language in turn, then the words are dealt by all of them", async () => {
    const welcome = await visit();
    welcome.toggle("de");
    welcome.toggle("cs");
    await welcome.saveLanguages();
    expect(welcome.levelLang.value).toBe("de");
    welcome.pickLevel("B1");
    expect(welcome.levelLang.value).toBe("cs");
    welcome.pickLevel("A1");
    expect(server.firstWords).not.toHaveBeenCalled();
    await settle();
    expect(server.updateSettings).toHaveBeenLastCalledWith({ levels: { de: "B1", cs: "A1" } });
    expect(server.onboardingStep).toHaveBeenLastCalledWith("demo");
    expect(welcome.step.value).toBe("feed");
    expect(welcome.words.feedView.value?.item.answer).toBe("Hund");
  });

  it("sends no level of a language that was taken back", async () => {
    const welcome = await visit();
    await toGames(welcome);
    welcome.back();
    welcome.back();
    expect(welcome.step.value).toBe("languages");
    welcome.toggle("de");
    welcome.toggle("cs");
    await welcome.saveLanguages();
    welcome.pickLevel("A2");
    await settle();
    expect(server.updateSettings).toHaveBeenLastCalledWith({ levels: { cs: "A2" } });
  });
});

describe("the games", () => {
  it("goes from feeding to spelling to the end by itself, keeping every word met", async () => {
    const welcome = await visit();
    await toGames(welcome);
    welcome.words.play(0);
    expect(welcome.words.met.value.map((item) => welcome.words.stateOf(item))).toEqual(["saved"]);
    await vi.advanceTimersByTimeAsync(1000);
    welcome.words.play(0);
    expect(welcome.step.value).toBe("feed");
    await vi.advanceTimersByTimeAsync(1000);
    expect(welcome.step.value).toBe("snake");
    expect(server.saveFirstWord.mock.calls).toEqual([
      ["Hund", "de"],
      ["Brot", "de"],
    ]);

    spell(welcome);
    await settle();
    expect(server.completeOnboarding).toHaveBeenCalledTimes(1);
    expect(welcome.step.value).toBe("snake");
    await vi.advanceTimersByTimeAsync(1200);
    expect(welcome.step.value).toBe("done");
    expect(welcome.ending.value).toEqual(END);
    expect(server.completeOnboarding).toHaveBeenCalledTimes(1);
    expect(voice.say).toHaveBeenCalledTimes(3);
  });

  it("asks a missed word once more, and keeps it once", async () => {
    const welcome = await visit();
    await toGames(welcome);
    welcome.words.play(1);
    welcome.words.goOn();
    await nextTick();
    welcome.words.play(0);
    await vi.advanceTimersByTimeAsync(1000);
    expect(welcome.words.feedView.value?.item).toMatchObject({ answer: "Hund", returned: true });
    welcome.words.play(0);
    await vi.advanceTimersByTimeAsync(1000);
    expect(welcome.step.value).toBe("snake");
    expect(server.saveFirstWord).toHaveBeenCalledTimes(2);
  });

  it("offers a word the server refused, and takes out one the learner does not want", async () => {
    server.saveFirstWord.mockRejectedValueOnce(new Error("offline"));
    const welcome = await visit();
    await toGames(welcome);
    welcome.words.play(0);
    await vi.advanceTimersByTimeAsync(1000);
    const [met] = welcome.words.met.value;
    if (!met) throw new Error("no word");
    expect(welcome.words.stateOf(met)).toBe("unsaved");

    await welcome.words.changeWord(met, "save");
    // Removed before the save was answered.
    await welcome.words.changeWord(met, "remove");
    expect(server.removeEntry).toHaveBeenCalledWith(1);
    expect(welcome.words.met.value.map((item) => welcome.words.stateOf(item))).toEqual(["removed"]);
  });

  it("can be skipped one after the other", async () => {
    const welcome = await visit();
    await toGames(welcome);
    welcome.skip();
    expect(welcome.step.value).toBe("snake");
    welcome.skip();
    await settle();
    expect(welcome.step.value).toBe("done");
    expect(welcome.words.met.value).toEqual([]);
  });

  it("is not opened by words that come after the learner went back", async () => {
    const welcome = await visit();
    welcome.toggle("de");
    await welcome.saveLanguages();
    server.firstWords.mockResolvedValueOnce({ words: null, audio: "off" });
    welcome.pickLevel("A1");
    welcome.back();
    await settle();
    expect(welcome.step.value).toBe("level");
    expect(server.completeOnboarding).not.toHaveBeenCalled();
  });

  it("can be asked for again when the words did not come", async () => {
    server.firstWords.mockRejectedValueOnce(new Error("offline"));
    const welcome = await visit();
    await toGames(welcome);
    expect(welcome.dealFailed.value).toBe(true);
    await welcome.retryDeal();
    expect(welcome.words.feedView.value?.item.answer).toBe("Hund");
  });

  it("opens again where a reload interrupted it", async () => {
    server.onboarding.mockResolvedValue({ onboarded: false, step: 3 });
    settings.value = { ...settings.value, learningLangs: ["de"] } as Settings;
    const welcome = await visit();
    expect(welcome.step.value).toBe("feed");
    expect(server.updateSettings).not.toHaveBeenCalled();
  });
});

describe("the end", () => {
  it("opens at once when there is nothing to play, and after a reload", async () => {
    server.firstWords.mockResolvedValue({ words: null, audio: "off" });
    const welcome = await visit();
    await toGames(welcome);
    expect(welcome.step.value).toBe("done");

    server.onboarding.mockResolvedValue({ onboarded: true, step: 3 });
    expect((await visit()).ending.value).toEqual(END);
  });

  it("goes back to the languages when the server has none", async () => {
    server.completeOnboarding.mockRejectedValueOnce(new ApiError(409, { code: "languages_missing" }));
    const welcome = await visit();
    await toGames(welcome);
    await welcome.finish();
    expect(welcome.step.value).toBe("languages");
  });

  it("leads to the games, or to the page the learner was going to", async () => {
    expect((await visit()).next.value).toBe("/learn/games/");
    expect((await visit("?next=%2Fpromo%2F%3Fcode%3DA")).next.value).toBe("/promo/?code=A");
  });

  it("buys at the price that was shown", async () => {
    server.checkout.mockResolvedValue({ url: "https://pay.test/1" });
    const welcome = await visit();
    await welcome.finish();
    await welcome.buy();
    expect(server.checkout).toHaveBeenCalledWith("pro", true);
    expect(leave).toHaveBeenCalledWith("https://pay.test/1");
  });

  it("takes the offer back once it is over", async () => {
    server.checkout.mockRejectedValue(new ApiError(409, { code: "offer_ended" }));
    const welcome = await visit();
    await welcome.finish();
    await welcome.buy();
    expect(leave).not.toHaveBeenCalled();
    expect(welcome.offerEnded.value).toBe(true);
    expect(welcome.ending.value).toEqual({ ...END, offer: null });
  });
});

describe("a friend's guest", () => {
  const search = "?next=%2Ffriends%2F%3Finvite%3Dabc";
  beforeEach(() => {
    server.openFriendInvite.mockResolvedValue({
      status: "open",
      inviter: { nickname: "wolf" },
      word: { sourceLang: "de" },
    });
  });

  it("gets in with the languages alone, the word's own already picked", async () => {
    const welcome = await visit(search);
    expect(welcome.learning.value).toEqual(["de"]);
    await welcome.saveLanguages();
    expect(server.completeOnboarding).toHaveBeenCalledWith(true);
    expect(leave).toHaveBeenCalledWith("/friends/?invite=abc");
  });

  it("starts the rest from the languages later", async () => {
    server.onboarding.mockResolvedValue({ onboarded: true, step: 2 });
    settings.value = { ...settings.value, learningLangs: ["de"] } as Settings;
    expect((await visit()).step.value).toBe("languages");
  });
});
