/**
 * Spec — the bot's 🎓 Learning modes on the web, same gates, quotas and billing:
 *
 * 1. Mentor chat answers a question with the client-held thread, bills one "[mentor]"
 *    row, refuses Free with 403 feature_locked and stops at the plan's daily cap (429).
 * 2. Grammar check returns each mistake with its localized category, bills one
 *    "[grammarCheck]" row, stops at the plan's daily cap (Free: 5) with 429
 *    grammar_limit, and an out-of-set text spends credits but no daily check.
 * 3. Expressions returns a generated expression and bills "[expression]"; an exhausted
 *    credit meter refuses with 429 limit before any AI call.
 * 3a. A learned-language expression carries a signed token and the plan's word audio state: a plan
 *    with it hears exactly the shown text, a plan without gets 403 locked, and a forged or another
 *    learner's token is refused with no synthesis. One in the learner's own language has no audio.
 * 4. Word picker lists the angles for the learner's languages, generates a set,
 *    saves an item into the dictionary (idempotently) and saves the rest at once;
 *    another user's set is not theirs to save. Each item carries the dictionary entry it
 *    was saved as (null before) — single save and save-all both hand it back — so the card
 *    can remove and restore it like a translation.
 * 4a. A picked item speaks before it is saved: the server reads the word from the stored
 *    item (never from the client) and answers with audio; another user's item is 404.
 * 5. Videos: a plan with no allowance is refused (429 video_limit) — except a curated
 *    starter video, which a Free user gets once as a trial; confirm bills "[video]",
 *    the extraction completes in the background, and a phrase saves into the dictionary.
 * 5a. A learner recommends a channel and the others see it; one like recommends a channel of ours or a video of the
 *    day to everyone, the most liked first; a title is translated once and shared.
 * 6. Videos by creator: the listing offers popular creators for the learner's languages; a
 *    creator's videos come from their own channel (5 min – 2 h), a provider failure
 *    answers 502 search_failed, and a found video goes through the same submit flow as a
 *    pasted link.
 */
import {
  getDb,
  getLang,
  placementRepository,
  userRepository,
  vocabularyRepository,
  wordPickerPresetRepository,
} from "@polyglot/adapter-db";
import {
  fetchChannel,
  fetchMetadata,
  fetchTranscript,
  resolveChannelId,
  searchVideos,
} from "@polyglot/adapter-youtube";
import { type AIPort, getVideoSuggestionsForLangs, grammarCheckResultSchema } from "@polyglot/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { arrangeOnboardedTranslator } from "../../bot/src/test-helpers/integration/arrange.js";
import { uniqueTelegramId } from "../../bot/src/test-helpers/integration/id-factory.js";
import { deterministicTranslateAi } from "../../bot/src/test-helpers/integration/translate-ai-mock.js";
import { createWebHarness, WEB_ORIGIN } from "./test-helpers/web-harness.js";

vi.mock("@polyglot/adapter-youtube", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@polyglot/adapter-youtube")>()),
  fetchMetadata: vi.fn(),
  fetchTranscript: vi.fn(),
  searchVideos: vi.fn(),
  resolveChannelId: vi.fn(),
  fetchChannel: vi.fn(),
}));

const MISTAKE = {
  fragment: "do škola",
  correction: "do školy",
  category: "agreement",
  explanation: "After do the noun takes the genitive.",
  example: "Jdu do obchodu.",
};
const GOLDFISH = {
  expression: "Be a goldfish",
  meaning: "Forget a mistake quickly and move on.",
  sourceKind: "series",
  sourceTitle: "Ted Lasso",
  example: "Missed the penalty? Be a goldfish.",
};
// Of the learner's [en, cs], as rolled by the seeded pickExpressionAngle.
const SEED_OWN = 0;
const SEED_LEARNED = 1;
const PICKED = ["prozvonit", "vyzvánět"].map((word) => ({
  word,
  nativeTranslation: `${word} translated`,
  emoji: "📞",
  type: "word",
  level: "B2",
  exampleTarget: `${word} v větě`,
  exampleNative: "in a sentence",
  note: "no single English word for this",
}));
// Fits only the schema that translates words written ahead: the one that picks them wants more fields.
const TRANSLATED = {
  items: ["deadline", "salary"].map((word) => ({
    word,
    nativeTranslation: `${word} translated`,
    exampleNative: "in a sentence",
    note: "a dark story",
  })),
};
const EXTRACTED = {
  phrases: [
    {
      phrase: "nice phrase",
      nativeTranslation: "pěkná fráze",
      emoji: "✨",
      type: "phrase",
      level: "B1",
      context: "what a nice phrase",
      timestampSeconds: 6,
    },
  ],
};

/** Each practice's fixture by schema; anything else (a saved item's enrichment) falls through to translate. */
function learnAi(detectedLanguage = "cs") {
  const translate = deterministicTranslateAi();
  const calls: string[] = [];
  const prompts: string[] = [];
  const generateObject: AIPort["generateObject"] = async (prompt, schema, model, options) => {
    prompts.push(String(prompt));
    if (schema === grammarCheckResultSchema) {
      calls.push("grammar");
      return schema.parse({
        detectedLanguage,
        errors: [MISTAKE],
        correctedText: "Jdu do školy.",
        naturalAlternative: null,
      });
    }
    for (const [name, fixture] of [
      ["expression", GOLDFISH],
      ["curated", TRANSLATED],
      ["pick", { items: PICKED }],
      ["video", EXTRACTED],
      ["title", { translation: "Whales" }],
      ["channelCheck", { speaksTheLanguage: true, suitable: true }],
      ["fresh", { fit: [1] }],
      ["abouts", { channels: [{ number: 1, about: "A talk show with guests" }] }],
    ] as const) {
      const parsed = schema.safeParse(fixture);
      if (parsed.success) {
        calls.push(name);
        return parsed.data;
      }
    }
    return translate.generateObject!(prompt, schema, model, options);
  };
  const generateChat = vi.fn().mockResolvedValue("Use <b>do</b> with the genitive.");
  const generateSpeech = vi
    .fn<AIPort["generateSpeech"]>()
    .mockResolvedValue({ bytes: new Uint8Array([1, 2, 3]), generationId: null });
  return {
    ai: { ...translate, generateObject, generateChat, generateSpeech },
    calls,
    prompts,
    generateChat,
    generateSpeech,
  };
}

async function arrange(
  plan?: string,
  detectedLanguage?: string,
  languages = { nativeLang: "en", learningLangs: ["cs"] },
) {
  const fixture = learnAi(detectedLanguage);
  const web = await createWebHarness({
    ai: fixture.ai,
    settings: {
      getVideoVocabularyConfig: vi
        .fn()
        .mockResolvedValue({ minPhrases: 1, maxPhrases: 5, extractionModelId: "test/extract" }),
    },
  });
  const telegramId = uniqueTelegramId();
  const userId = await arrangeOnboardedTranslator(telegramId, {
    ...languages,
    ...(plan ? { plan } : {}),
  });
  const { cookie } = await web.login(telegramId);
  const ledger = web.bot.services.translationRequestRepository;
  const billed = (tag: string) => ledger.countRequestsInWindow(userId, tag, new Date(0));
  return { web, cookie, userId, ...fixture, ledger, billed };
}

beforeEach(() => {
  vi.mocked(fetchMetadata).mockReset();
  vi.mocked(fetchTranscript).mockReset();
  vi.mocked(searchVideos).mockReset();
  vi.mocked(fetchChannel).mockReset();
});

describe("web mentor chat", () => {
  it("answers with the client-held thread and bills one mentor turn", async () => {
    const { web, cookie, generateChat, billed } = await arrange("plus");

    const res = await web.call(cookie, "POST", "/api/mentor/chat", {
      question: "And in writing?",
      history: [
        { role: "user", content: "Is 'do školy' right?" },
        { role: "assistant", content: "Yes." },
      ],
    });

    expect(res).toEqual({
      status: 200,
      body: { question: "And in writing?", answer: "Use <b>do</b> with the genitive." },
    });
    const turns = generateChat.mock.calls[0]![0] as { role: string; content: string }[];
    expect(turns.map((turn) => turn.role)).toEqual(["system", "user", "assistant", "user"]);
    expect(turns.at(-1)).toEqual({ role: "user", content: "And in writing?" });
    expect(await billed("[mentor]")).toBe(1);
  });

  it("refuses Free, and stops a paid plan at its daily cap without calling the AI", async () => {
    const free = await arrange();
    expect(await free.web.call(free.cookie, "POST", "/api/mentor/chat", { question: "Hi?" })).toEqual({
      status: 403,
      body: { code: "feature_locked", feature: "mentor" },
    });

    const plus = await arrange("plus");
    for (let turn = 0; turn < 30; turn += 1)
      await plus.ledger.logTranslationRequest(plus.userId, "[mentor]", null, [], 0);
    expect(await plus.web.call(plus.cookie, "POST", "/api/mentor/chat", { question: "Hi?" })).toEqual({
      status: 429,
      body: { code: "mentor_limit", limit: 30 },
    });
    expect(plus.generateChat).not.toHaveBeenCalled();
  });

  it("refuses a question over the bot's length cap", async () => {
    const { web, cookie } = await arrange("plus");
    const res = await web.call(cookie, "POST", "/api/mentor/chat", { question: "x".repeat(1001) });
    expect(res).toEqual({ status: 400, body: { code: "too_long", max: 1000 } });
  });
});

describe("web grammar check", () => {
  it("lists each mistake with its category and bills one check", async () => {
    const { web, cookie, billed } = await arrange();

    const res = await web.call(cookie, "POST", "/api/grammar-check", { text: "Jdu do škola." });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: "checked",
      language: "cs",
      correctedText: "Jdu do školy.",
      errors: [{ ...MISTAKE, categoryLabel: expect.any(String) }],
    });
    expect(await billed("[grammarCheck]")).toBe(1);
  });

  it("stops Free at five checks a day before any AI call", async () => {
    const { web, cookie, calls, billed } = await arrange();
    for (let turn = 0; turn < 5; turn += 1) {
      expect((await web.call(cookie, "POST", "/api/grammar-check", { text: `Věta ${turn}.` })).status).toBe(200);
    }

    const res = await web.call(cookie, "POST", "/api/grammar-check", { text: "Šestá věta." });

    expect(res).toEqual({ status: 429, body: { code: "grammar_limit", limit: 5 } });
    expect(calls.filter((call) => call === "grammar")).toHaveLength(5);
    expect(await billed("[grammarCheck]")).toBe(5);
  });

  it("names the checkable languages for an out-of-set text without spending a daily check", async () => {
    const { web, cookie, billed } = await arrange(undefined, "de");

    const res = await web.call(cookie, "POST", "/api/grammar-check", { text: "Ich gehe in die Schule." });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: "unsupported_language", languages: expect.any(Array) });
    expect(await billed("[grammarCheck]")).toBe(0);
    expect(await billed("[grammarCheckOutOfSet]")).toBe(1);
  });
});

describe("web expressions", () => {
  it("returns an expression and bills it; an exhausted meter refuses before the AI", async () => {
    const { web, cookie, userId, ledger, calls, billed } = await arrange();

    const res = await web.call(cookie, "POST", "/api/expressions", {});
    expect(res.status).toBe(200);
    expect((res.body as { expression: { expression: string } }).expression.expression).toBe("Be a goldfish");
    expect(await billed("[expression]")).toBe(1);

    // Free's 30 daily credits, spent.
    await ledger.logTranslationRequest(userId, "[translate]", null, [], 30);
    const refused = await web.call(cookie, "POST", "/api/expressions", { avoid: ["Be a goldfish"] });
    expect(refused.status).toBe(429);
    expect(refused.body).toMatchObject({ code: "limit", reason: "plan" });
    expect(calls.filter((call) => call === "expression")).toHaveLength(1);
  });

  type Shown = { expression: { lang: string; audio: { access: string; token: string } | null } };

  /** The language is rolled per request, so the roll is pinned: SEED_OWN lands on English, SEED_LEARNED on Czech. */
  async function showExpression({ web, cookie }: Awaited<ReturnType<typeof arrange>>, seed: number) {
    const random = vi.spyOn(Math, "random").mockReturnValue(seed / 2 ** 31);
    try {
      return ((await web.call(cookie, "POST", "/api/expressions", {})).body as Shown).expression;
    } finally {
      random.mockRestore();
    }
  }

  it("is in the language of the plan when asked for one, and only in one they study", async () => {
    const { web, cookie, billed } = await arrange();
    const random = vi.spyOn(Math, "random").mockReturnValue(SEED_OWN);
    const res = await web.call(cookie, "POST", "/api/expressions", { lang: "cs" }).finally(() => random.mockRestore());
    expect((res.body as Shown).expression.lang).toBe("cs");
    expect((await web.call(cookie, "POST", "/api/expressions", { lang: "de" })).status).toBe(400);
    expect(await billed("[expression]")).toBe(1);
  });

  it("speaks the shown expression, and only to the learner it was shown to", async () => {
    const learner = await arrange("pro");
    const shown = await showExpression(learner, SEED_LEARNED);
    expect(shown).toMatchObject({ lang: "cs", audio: { access: "ok", token: expect.any(String) } });
    const token = shown.audio!.token;

    const res = await learner.web.app.inject({
      method: "POST",
      url: "/api/expressions/audio",
      headers: { cookie: learner.cookie, origin: WEB_ORIGIN },
      payload: { token },
    });

    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toBe("audio/mpeg");
    expect(res.rawPayload).toEqual(Buffer.from([1, 2, 3]));
    expect(learner.generateSpeech).toHaveBeenCalledWith(
      expect.objectContaining({ text: "Be a goldfish", userId: learner.userId }),
    );

    const stranger = await arrange("pro");
    for (const refused of [token, `${token}x`, ""]) {
      expect(await stranger.web.call(stranger.cookie, "POST", "/api/expressions/audio", { token: refused })).toEqual({
        status: 400,
        body: { code: "invalid_token" },
      });
    }
    expect(stranger.generateSpeech).not.toHaveBeenCalled();
  });

  it("locks the sound for a plan without word audio", async () => {
    const learner = await arrange();
    const shown = await showExpression(learner, SEED_LEARNED);
    expect(shown.audio?.access).toBe("locked");

    const res = await learner.web.call(learner.cookie, "POST", "/api/expressions/audio", { token: shown.audio!.token });

    expect(res).toEqual({ status: 403, body: { code: "locked" } });
    expect(learner.generateSpeech).not.toHaveBeenCalled();
  });

  it("offers no sound for an expression in the learner's own language", async () => {
    expect(await showExpression(await arrange("pro"), SEED_OWN)).toMatchObject({ lang: "en", audio: null });
  });
});

describe("web word picker", () => {
  async function arrangeAngle(slug: string): Promise<number> {
    const preset = await wordPickerPresetRepository.create({
      slug,
      emoji: "🕳",
      title: "No word for this at home",
      titleI18n: {},
      prompt: "Pick words this language has a single word for.",
      learningLangs: [],
      sortOrder: 10,
      isActive: true,
    });
    return preset.id;
  }

  type PickedSet = {
    status: string;
    audio: string;
    run: { id: number };
    items: { id: number; word: string; saved: boolean; entryId: number | null }[];
  };

  it("lists angles, generates a set, saves an item into the dictionary and the rest at once", async () => {
    const { web, cookie, userId, billed } = await arrange();
    const presetId = await arrangeAngle(`web-angle-${userId}`);

    const presets = (await web.call(cookie, "GET", "/api/word-picker/presets")).body as {
      presets: { id: number; langs: { code: string }[] }[];
    };
    expect(presets.presets.find((p) => p.id === presetId)?.langs.map((l) => l.code)).toEqual(["cs"]);

    const set = await web.call(cookie, "POST", "/api/word-picker/sets", { presetId, lang: "cs" });
    expect(set.status).toBe(200);
    const picked = set.body as PickedSet;
    expect(picked.status).toBe("generated");
    expect(picked.items.map((item) => item.word)).toEqual(["prozvonit", "vyzvánět"]);
    expect(await billed("[wordPick]")).toBe(1);

    const first = picked.items[0]!;
    expect(first.entryId).toBeNull();
    const cs = getLang("cs")!;
    const saved = await web.call(cookie, "POST", `/api/word-picker/items/${first.id}/save`);
    const entry = await vocabularyRepository.findByOriginalAndSource(userId, "prozvonit", cs.id);
    expect(entry).not.toBeNull();
    expect(saved).toEqual({ status: 200, body: { saved: 1, alreadySaved: false, entryId: entry!.id } });
    expect(await web.call(cookie, "POST", `/api/word-picker/items/${first.id}/save`)).toEqual({
      status: 200,
      body: { saved: 0, alreadySaved: true, entryId: entry!.id },
    });

    const all = await web.call(cookie, "POST", `/api/word-picker/runs/${picked.run.id}/save-all`);
    const second = await vocabularyRepository.findByOriginalAndSource(userId, "vyzvánět", cs.id);
    expect(second).not.toBeNull();
    expect(all).toEqual({
      status: 200,
      body: { saved: 1, alreadySaved: false, entries: [{ itemId: picked.items[1]!.id, entryId: second!.id }] },
    });

    // The day's plan on the Path sends the learner here for new words, so it counts them: in their own language.
    await userRepository.updateAudienceGroup(userId, "tester");
    await userRepository.updateLearningLangs(userId, ["cs", "en"]);
    for (const lang of ["cs", "en"]) {
      await placementRepository.add({ userId, lang, from: null, to: "A1", answers: "new", missed: [] });
    }
    const path = (await web.call(cookie, "GET", "/api/path")).body as {
      languages: { lang: string; plan: { tasks: { id: string }[] } | null }[];
    };
    const wordsOf = (code: string) =>
      path.languages.find(({ lang }) => lang === code)?.plan?.tasks.find(({ id }) => id === "words");
    expect(wordsOf("en")).toMatchObject({ count: 0 });
    expect(wordsOf("cs")).toMatchObject({ count: 2, done: false });

    const stranger = await arrange();
    expect(
      (await stranger.web.call(stranger.cookie, "POST", `/api/word-picker/runs/${picked.run.id}/save-all`)).status,
    ).toBe(404);
  });

  it("offers a topic only for the languages that have enough words for it", async () => {
    const { web, cookie } = await arrange();
    const { presets } = (await web.call(cookie, "GET", "/api/word-picker/presets")).body as {
      presets: { slug: string }[];
    };
    const slugs = presets.map((preset) => preset.slug);
    expect(slugs).toContain("said-vs-meant");
    expect(slugs).not.toContain("self-contradicting");
    expect(slugs).not.toContain("dark-past");
  });

  it("shows the words written ahead for a topic, and nothing the model added to them", async () => {
    const { web, cookie, calls, billed } = await arrange(undefined, undefined, {
      nativeLang: "ru",
      learningLangs: ["en"],
    });
    const { presets } = (await web.call(cookie, "GET", "/api/word-picker/presets")).body as {
      presets: { id: number; slug: string }[];
    };
    const presetId = presets.find((preset) => preset.slug === "dark-past")!.id;

    const set = await web.call(cookie, "POST", "/api/word-picker/sets", { presetId, lang: "en" });

    expect((set.body as PickedSet).items).toEqual([
      expect.objectContaining({
        word: "deadline",
        nativeTranslation: "deadline translated",
        exampleTarget: "The deadline for the report is Friday.",
        note: "a dark story",
      }),
    ]);
    expect(calls).toEqual(["curated"]);
    expect(await billed("[wordPick]")).toBe(1);
  });

  it("moves a topic behind the ones not opened yet once its words were shown", async () => {
    const { web, cookie, userId } = await arrange();
    const opened = await arrangeAngle(`web-angle-opened-${userId}`);
    const fresh = await arrangeAngle(`web-angle-fresh-${userId}`);

    expect((await web.call(cookie, "POST", "/api/word-picker/sets", { presetId: opened, lang: "cs" })).status).toBe(
      200,
    );

    const { presets } = (await web.call(cookie, "GET", "/api/word-picker/presets")).body as {
      presets: { id: number; slug: string }[];
    };
    expect(presets.at(-1)).toMatchObject({ id: opened, slug: `web-angle-opened-${userId}` });
    expect(presets.map((p) => p.id)).toContain(fresh);
  });

  it("picks the words for the scene of a step of the Path, at the level of that step", async () => {
    const { web, cookie, userId, prompts } = await arrange("plus");
    await userRepository.updateAudienceGroup(userId, "tester");
    await userRepository.setLanguageLevel(userId, "cs", "C1");
    const pick = (skill: string) => web.call(cookie, "POST", "/api/word-picker/sets", { skill, lang: "cs" });
    const title = "Say hello, introduce yourself and say goodbye";
    expect(await pick("A1.1.1")).toMatchObject({
      status: 200,
      body: { status: "generated", run: { presetId: null, title } },
    });
    expect(prompts.at(-1)).toContain("Say your name and ask theirs");
    expect(prompts.at(-1)).toContain("A1-level");
    expect(await pick("Z9.1.1")).toMatchObject({ status: 404 });
  });

  it("follows the learner's own topics of the Path: words, games, phrases and the mentor", async () => {
    const { web, cookie, userId, prompts, generateChat, billed } = await arrange("plus");
    await userRepository.updateAudienceGroup(userId, "tester");
    await userRepository.setLanguageLevel(userId, "cs", "C1");
    await placementRepository.add({ userId, lang: "cs", from: "A1", to: "A2", answers: "new", missed: [] });
    const pick = (topic: string) => web.call(cookie, "POST", "/api/word-picker/sets", { topic, lang: "cs" });
    expect(await pick("biology")).toMatchObject({ status: 404 });
    await web.call(cookie, "PUT", "/api/path/topics", { topics: ["biology", "chess"] });

    const set = await pick("biology");
    expect(set).toMatchObject({
      status: 200,
      body: { status: "generated", run: { presetId: null, title: "Biology" } },
    });
    expect(prompts.at(-1)).toContain("genetics");
    // At the level found by the test, not at the goal.
    expect(prompts.at(-1)).toContain("A2-level");
    expect(await pick("chess")).toMatchObject({ status: 200, body: { status: "empty" } });
    expect(prompts.at(-1)).toContain('topic: "chess"');
    expect(prompts.at(-1)).toContain("prozvonit");
    expect(await billed("[wordPick]")).toBe(2);
    expect(await pick("sport")).toMatchObject({ status: 404 });

    // The older word waits longer, yet the one saved on the topic opens the game.
    const cs = getLang("cs")!;
    const { id: older } = await vocabularyRepository.create(userId, {
      original: "kniha",
      sourceLangId: cs.id,
      inputType: "word",
      translations: [{ targetLangId: getLang("en")!.id, text: "book" }],
    });
    const item = (set.body as PickedSet).items[0]!;
    await web.call(cookie, "POST", `/api/word-picker/items/${item.id}/save`);
    const { game } = (await web.call(cookie, "POST", "/api/games/feed", { language: "cs" })).body as {
      game: { items: { entryId: number | null }[] };
    };
    const topicWord = await vocabularyRepository.findByOriginalAndSource(userId, item.word, cs.id);
    const own = game.items.flatMap(({ entryId }) => entryId ?? []);
    expect(own).toEqual([topicWord!.id, older]);

    expect((await web.call(cookie, "POST", "/api/expressions", {})).status).toBe(200);
    expect(prompts.at(-1)).toMatch(/Theme: ("chess"|biology)/);
    await web.call(cookie, "POST", "/api/mentor/chat", { question: "Hi?" });
    expect(JSON.stringify(generateChat.mock.calls.at(-1)?.[0])).toContain("genetics");

    await web.call(cookie, "PUT", "/api/path/choice", { on: false });
    expect(await pick("biology")).toMatchObject({ status: 404 });
    await web.call(cookie, "POST", "/api/mentor/chat", { question: "Hi?" });
    expect(JSON.stringify(generateChat.mock.calls.at(-1)?.[0])).not.toContain("genetics");
  });

  it("speaks a picked item from the stored word, and only to its owner", async () => {
    const { web, cookie, userId, generateSpeech } = await arrange("pro");
    const presetId = await arrangeAngle(`web-angle-audio-${userId}`);
    const picked = (await web.call(cookie, "POST", "/api/word-picker/sets", { presetId, lang: "cs" }))
      .body as PickedSet;
    expect(picked.audio).toBe("ok");
    const item = picked.items[0]!;

    const res = await web.app.inject({
      method: "GET",
      url: `/api/word-picker/items/${item.id}/audio`,
      headers: { cookie },
    });

    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toBe("audio/mpeg");
    expect(res.rawPayload).toEqual(Buffer.from([1, 2, 3]));
    expect(generateSpeech).toHaveBeenCalledWith(expect.objectContaining({ text: "prozvonit", userId }));

    const stranger = await arrange("pro");
    const foreign = await stranger.web.app.inject({
      method: "GET",
      url: `/api/word-picker/items/${item.id}/audio`,
      headers: { cookie: stranger.cookie },
    });
    expect(foreign.statusCode).toBe(404);
  });

  it("refuses a set once the credit meter is spent", async () => {
    const { web, cookie, userId, ledger, calls } = await arrange();
    const presetId = await arrangeAngle(`web-angle-spent-${userId}`);
    await ledger.logTranslationRequest(userId, "[translate]", null, [], 30);

    const res = await web.call(cookie, "POST", "/api/word-picker/sets", { presetId, lang: "cs" });

    expect(res.status).toBe(429);
    expect(calls).not.toContain("pick");
  });
});

describe("web videos", () => {
  function uniqueVideoId(): string {
    return String(uniqueTelegramId()).slice(-11).padStart(11, "0");
  }

  async function waitForStatus(
    web: Awaited<ReturnType<typeof arrange>>["web"],
    cookie: string,
    id: number,
    status: string,
  ): Promise<{ phrases: { id: number; phrase: string }[] }> {
    return vi.waitFor(async () => {
      const res = await web.call(cookie, "GET", `/api/videos/${id}`);
      const body = res.body as { video: { status: string }; phrases: { id: number; phrase: string }[] };
      expect(body.video.status).toBe(status);
      return body;
    });
  }

  it("refuses a plan with no video allowance", async () => {
    const { web, cookie } = await arrange();
    const res = await web.call(cookie, "POST", "/api/videos", { url: `https://youtu.be/${uniqueVideoId()}` });
    expect(res).toEqual({ status: 429, body: { code: "video_limit" } });
    expect(fetchMetadata).not.toHaveBeenCalled();
  });

  it("gives Free one curated starter video, extracts it after a billed confirm, and saves a phrase", async () => {
    const { web, cookie, userId, billed } = await arrange();
    vi.mocked(fetchMetadata).mockResolvedValue({
      title: "Starter",
      channel: "Easy Czech",
      durationSeconds: 60,
    } as Awaited<ReturnType<typeof fetchMetadata>>);
    vi.mocked(fetchTranscript).mockResolvedValue({
      text: "nice phrase",
      segments: [{ text: "nice phrase", offset: 6, duration: 4 }],
      type: "auto-generated",
      language: "cs",
    } as Awaited<ReturnType<typeof fetchTranscript>>);
    const suggestion = getVideoSuggestionsForLangs(["cs"])[0];
    if (!suggestion) throw new Error("no curated Czech video to try");

    const submitted = await web.call(cookie, "POST", "/api/videos", {
      suggestion: { lang: suggestion.lang, index: suggestion.index },
    });
    expect(submitted.status).toBe(200);
    const video = (submitted.body as { status: string; video: { id: number } }).video;
    expect((submitted.body as { status: string }).status).toBe("confirm");

    expect((await web.call(cookie, "POST", `/api/videos/${video.id}/confirm`)).status).toBe(202);
    expect(await billed("[video]")).toBe(1);
    const done = await waitForStatus(web, cookie, video.id, "completed");
    expect(done.phrases.map((p) => p.phrase)).toEqual(["nice phrase"]);
    expect(done).toMatchObject({ video: { channel: "Easy Czech", videoId: expect.any(String) }, totalPhrases: 1 });

    expect(await web.call(cookie, "POST", `/api/videos/phrases/${done.phrases[0]!.id}/save`)).toEqual({
      status: 200,
      body: { saved: 1, alreadySaved: false },
    });
    expect(await vocabularyRepository.findByOriginalAndSource(userId, "nice phrase", getLang("cs")!.id)).not.toBeNull();

    // Past the giveaway, a link of its own meets the plan again.
    const again = await web.call(cookie, "POST", "/api/videos", { url: `https://youtu.be/${uniqueVideoId()}` });
    expect(again).toEqual({ status: 429, body: { code: "video_limit" } });
  });

  it("finds a creator's videos in the learning language and submits a found one like a link", async () => {
    const { web, cookie } = await arrange("plus");
    const listing = (await web.call(cookie, "GET", "/api/videos")).body as {
      creators: { lang: string; groups: { creators: { id: string; name: string }[] }[] }[];
    };
    expect(listing.creators.map((entry) => entry.lang)).toEqual(["cs"]);
    const creator = listing.creators[0]!.groups.find(({ creators }) => creators.length > 0)!.creators[0]!;

    const fitting = uniqueVideoId();
    const upload = { title: "Rozhovor", views: 10, publishedAt: new Date(Date.now() - 86_400_000) };
    vi.mocked(fetchChannel).mockResolvedValue({
      name: "Kanál",
      description: "Talk show",
      avatarUrl: "https://yt3.ggpht.com/krause",
      videos: [
        { ...upload, videoId: uniqueVideoId(), durationSeconds: 60 },
        { ...upload, videoId: fitting, durationSeconds: 3600 },
      ],
    });
    const res = await web.call(cookie, "GET", `/api/videos/search?lang=cs&creator=${creator.id}`);
    const found = (res.body as { videos: { videoId: string; url: string }[] }).videos;
    expect(found.map((video) => video.videoId)).toEqual([fitting]);

    vi.mocked(fetchMetadata).mockResolvedValue({ title: "Rozhovor", channel: "@c", durationSeconds: 3600 } as Awaited<
      ReturnType<typeof fetchMetadata>
    >);
    const submitted = await web.call(cookie, "POST", "/api/videos", { url: found[0]!.url });
    expect((submitted.body as { status: string }).status).toBe("confirm");
  });

  it("chooses the day's videos and describes the creators once, then answers everyone with the listing", async () => {
    const { web, cookie, calls } = await arrange("plus");
    await getDb().$client`delete from video_fresh_picks where language = 'cs'`;
    await getDb().$client`delete from video_creator_abouts where language = 'cs'`;
    type Listed = {
      creators: { fresh: unknown[] | null; groups: { creators: { id: string; about: string | null }[] }[] }[];
    };
    const listing = async (by: Awaited<ReturnType<typeof arrange>> | { web: typeof web; cookie: string }) =>
      ((await by.web.call(by.cookie, "GET", "/api/videos")).body as Listed).creators[0]!;

    const before = await listing({ web, cookie });
    expect(before.fresh).toBeNull();
    const { id } = before.groups.find(({ creators }) => creators.length > 0)!.creators[0]!;
    await web.bot.services.videoVocabularyRepository.saveCreatorProfile({
      language: "cs",
      creatorId: id,
      avatarUrl: null,
      description: "Show",
    });

    const videoId = uniqueVideoId();
    const publishedAt = new Date(Date.now() - 86_400_000);
    vi.mocked(fetchChannel).mockResolvedValue({
      name: "Kanál",
      description: "",
      avatarUrl: null,
      videos: [{ videoId, title: "Velryby", durationSeconds: 900, views: 10, publishedAt }],
    });
    const chosen = await web.call(cookie, "GET", "/api/videos/fresh?lang=cs");
    expect(chosen.body).toMatchObject({ videos: [{ videoId, title: "Velryby" }] });
    const described = await web.call(cookie, "GET", "/api/videos/creators?lang=cs");
    expect((described.body as { abouts: Record<string, string> }).abouts).toHaveProperty([id]);

    const after = await listing(await arrange("plus"));
    expect(after.fresh).toMatchObject([{ videoId, url: `https://www.youtube.com/watch?v=${videoId}` }]);
    expect(after.groups.flatMap((group) => group.creators).find((creator) => creator.id === id)?.about).not.toBeNull();

    const asked = calls.length;
    await web.call(cookie, "GET", "/api/videos/fresh?lang=cs");
    await web.call(cookie, "GET", "/api/videos/creators?lang=cs");
    expect(calls).toHaveLength(asked);
  });

  it("lists neither a video waiting for a yes nor a cancelled one, and picking a waiting one asks again", async () => {
    const { web, cookie } = await arrange("plus");
    vi.mocked(fetchMetadata).mockResolvedValue({ title: "Rozhovor", channel: "@c", durationSeconds: 3600 } as Awaited<
      ReturnType<typeof fetchMetadata>
    >);
    const url = `https://youtu.be/${uniqueVideoId()}`;
    const submit = async () =>
      (await web.call(cookie, "POST", "/api/videos", { url })).body as { status: string; video: { id: number } };
    const listed = async () => (await web.call(cookie, "GET", "/api/videos")).body;

    const first = await submit();
    expect(await listed()).toMatchObject({ videos: [], totalPages: 1 });
    expect(await submit()).toMatchObject({ status: "confirm", video: { id: first.video.id } });

    await web.call(cookie, "POST", `/api/videos/${first.video.id}/cancel`);
    expect(await listed()).toMatchObject({ videos: [], totalPages: 1 });
  });

  it("offers a recommended channel to the others, the most liked first", async () => {
    const first = await arrange("plus");
    const second = await arrange();
    type Channel = { id: string; channelId: string; name: string; liked: boolean; recommended: boolean };
    const groupsOf = async ({ web, cookie }: Awaited<ReturnType<typeof arrange>>) =>
      (
        (await web.call(cookie, "GET", "/api/videos")).body as {
          creators: { groups: { group: string; creators: Channel[] }[] }[];
        }
      ).creators[0]!.groups;
    const suffix = uniqueVideoId() + uniqueVideoId();
    const [one, two] = [`UC${suffix.slice(0, 21)}1`, `UC${suffix.slice(0, 21)}2`] as const;
    const ours = async (by: Awaited<ReturnType<typeof arrange>>) =>
      (await groupsOf(by))[0]!.creators.filter(({ channelId }) => channelId === one || channelId === two);
    vi.mocked(fetchChannel).mockResolvedValue({
      name: "Kanál o mostech",
      description: "Mosty",
      avatarUrl: "https://yt3.ggpht.com/bridges",
      videos: [{ videoId: uniqueVideoId(), title: "Mosty", durationSeconds: 900, views: 1, publishedAt: null }],
    });

    for (const channelId of [one, two]) {
      vi.mocked(resolveChannelId).mockResolvedValue(channelId);
      const res = await first.web.call(first.cookie, "POST", "/api/videos/channels", { lang: "cs", link: "@mosty" });
      expect(res).toEqual({ status: 200, body: { status: "added", name: "Kanál o mostech" } });
    }
    expect(await ours(second)).toMatchObject([
      { channelId: two, liked: false, recommended: true },
      { channelId: one, liked: false, recommended: true },
    ]);

    const like = (id: string, liked = true) =>
      second.web.call(second.cookie, "PUT", "/api/videos/likes", { id, liked });
    expect((await like(one)).status).toBe(204);
    expect(await ours(second)).toMatchObject([
      { channelId: one, liked: true },
      { channelId: two, liked: false },
    ]);
    // The first learner sees the same order, with their own likes.
    expect(await ours(first)).toMatchObject([
      { channelId: one, liked: true },
      { channelId: two, liked: true },
    ]);
    await like(one, false);
    expect((await ours(second)).find(({ channelId }) => channelId === one)).toMatchObject({ liked: false });
    expect((await like("nope")).status).toBe(400);

    // One like moves a channel of ours from its group to the recommended, for everyone.
    const [recommended, own] = await groupsOf(second);
    const { channelId: catalogued } = own!.creators[0]!;
    expect(recommended!.creators.map(({ channelId }) => channelId)).not.toContain(catalogued);
    await like(catalogued);
    const after = await groupsOf(first);
    expect(after.filter(({ creators }) => creators.some(({ channelId }) => channelId === catalogued))).toMatchObject([
      { group: "recommended" },
    ]);
    await like(catalogued, false);

    const found = await second.web.call(second.cookie, "GET", `/api/videos/search?lang=cs&creator=${one}`);
    expect(found.body).toMatchObject({
      videos: [{ title: "Mosty", channel: "Kanál o mostech", liked: false, recommended: false }],
    });

    vi.mocked(resolveChannelId).mockResolvedValue(null);
    expect(await second.web.call(second.cookie, "POST", "/api/videos/channels", { lang: "cs", link: "what" })).toEqual({
      status: 400,
      body: { code: "invalid_link" },
    });
  });

  it("raises a video of the day that somebody likes, for everyone", async () => {
    const [mine, others] = [await arrange("plus"), await arrange("plus")];
    const video = { title: "Velryby", channel: "Kanál", durationSeconds: 900, views: 10, channelAvatarUrl: null };
    const [plain, liked] = [uniqueVideoId(), uniqueVideoId()];
    await mine.web.bot.services.videoVocabularyRepository.saveFreshVideos({
      language: "cs",
      day: new Date().toISOString().slice(0, 10),
      videos: [plain, liked].map((videoId) => ({ ...video, videoId })),
    });
    await mine.web.call(mine.cookie, "PUT", "/api/videos/likes", { id: liked, liked: true });
    const fresh = async ({ web, cookie }: typeof mine) =>
      (await web.call(cookie, "GET", "/api/videos/fresh?lang=cs")).body;
    expect(await fresh(mine)).toMatchObject({ videos: [{ videoId: liked, liked: true }, { videoId: plain }] });
    expect(await fresh(others)).toMatchObject({
      videos: [
        { videoId: liked, liked: false, recommended: true },
        { videoId: plain, liked: false, recommended: false },
      ],
    });
    await getDb().$client`delete from video_fresh_picks where language = 'cs'`;
  });

  it("translates a title into the native language once for everyone", async () => {
    const [one, two] = [await arrange(), await arrange()];
    const title = `Velryby ${uniqueVideoId()}`;
    for (const { web, cookie } of [one, two]) {
      expect(await web.call(cookie, "POST", "/api/videos/title", { title })).toEqual({
        status: 200,
        body: { translation: "Whales" },
      });
    }
    expect([one.calls, two.calls]).toEqual([["title"], []]);
    expect(await one.billed("[videoTitle]")).toBe(1);
  });

  it("answers 502 when the search provider fails, and 400 for an unknown creator", async () => {
    const { web, cookie } = await arrange("plus");
    vi.mocked(searchVideos).mockRejectedValue(new Error("down"));
    expect(await web.call(cookie, "GET", "/api/videos/search?lang=cs&q=hokej")).toEqual({
      status: 502,
      body: { code: "search_failed" },
    });
    vi.mocked(fetchChannel).mockRejectedValue(new Error("down"));
    expect((await web.call(cookie, "GET", "/api/videos/search?lang=cs&creator=kovy")).status).toBe(502);
    expect((await web.call(cookie, "GET", "/api/videos/search?lang=cs&creator=nope")).status).toBe(400);
  });
});
