/**
 * Spec — runQuickLookup, the browser extension's one-word translation (Task 94).
 *
 * 1. The selection is cleaned (quotes, commas, line breaks around the word). Anything that is not
 *    a word or short phrase is `rejected` before a cent is spent; a whole sentence as `sentence`.
 * 2. A foreign word is shown in the native language only; a word of the learner's own language in
 *    every language they learn.
 * 3. The cheapest source answers: the learner's dictionary, then answers other learners already
 *    got, then one AI call. The first two cost nothing and use up no allowance.
 * 4. The AI call has a hard output limit and asks for every language at once. Its answer is shared
 *    under the language the model named, not the one the page claimed.
 * 5. When the model says the word is in the learner's own language, the right languages are asked
 *    for in one more call; never a third.
 *    A language whose alphabet the word is not written in is never believed.
 * 6. Without any hint of the language, the learner's own languages are looked through before the
 *    AI is asked, and the AI is told which they are.
 * 7. The daily allowance comes from settings per plan; no plan and no role passes the safety cap.
 *    A lookup is recorded with zero credits, so normal translations are untouched.
 *    An extension opened for one person brings its own number: the larger of the two counts, never past the safety cap.
 * 8. A word read in a sentence is asked about in that sentence, and shared for that sentence only,
 *    as a hash. The bare word's answers step in only when the day's allowance is spent.
 */
import { describe, expect, it, vi } from "vitest";
import type { QuickTranslationEntry } from "../../../ports/quick-translation.repository.js";
import { guessLookupLanguage } from "../lookup-languages.js";
import { cleanSelection, type QuickLookupDeps, runQuickLookup } from "../quick-lookup.service.js";
import { quickLookupLimit, spentAllowance } from "../quick-lookup-allowance.js";
import {
  DEFAULT_QUICK_LOOKUP_CONFIG,
  EXTENSION_GRANT_DAILY,
  QUICK_LOOKUP_DAILY_CEILING,
} from "../quick-lookup-config.js";

const user = { id: 7, audienceGroup: "product" as const, subscriptionPlan: "free" as const };
const LANGS = [
  { id: 1, code: "ru" },
  { id: 2, code: "cs" },
  { id: 3, code: "de" },
];

function reply(textLang: string, words: Record<string, string>, syn: string[] = []) {
  return {
    fits: false,
    textLang,
    real: true,
    lookups: Object.entries(words).map(([lang, word]) => ({ lang, word, syn })),
  };
}

function setup(options: { used?: number; own?: unknown; shared?: QuickTranslationEntry[]; learning?: string[] } = {}) {
  const generateObject = vi.fn();
  const save = vi.fn().mockResolvedValue(undefined);
  const logTranslationRequest = vi.fn().mockResolvedValue(1);
  const deps = {
    settings: { getQuickLookupConfig: vi.fn().mockResolvedValue(DEFAULT_QUICK_LOOKUP_CONFIG) },
    translationRequests: {
      countRequestsInWindow: vi.fn().mockResolvedValue(options.used ?? 0),
      logTranslationRequest,
      getUserCreditsInWindow: vi.fn(),
    },
    users: {
      getSettings: vi.fn().mockResolvedValue({ nativeLang: "ru", learningLangs: options.learning ?? ["cs", "de"] }),
    },
    vocabulary: { findByOriginalAndSource: vi.fn().mockResolvedValue(options.own ?? null) },
    languageCache: { getLang: (code: string) => LANGS.find((lang) => lang.code === code), getAllLangs: () => LANGS },
    quickTranslations: { find: vi.fn().mockResolvedValue(options.shared ?? []), save },
    ai: { generateObject },
    logEvent: vi.fn(),
  } as unknown as QuickLookupDeps;
  return { deps, generateObject, save, logTranslationRequest };
}

describe("cleanSelection", () => {
  it.each([
    ["„kočka“,", "kočka"],
    ["  ice\n cream. ", "ice cream"],
    ["(well-known)", "well-known"],
    ["l'eau", "l'eau"],
    ["—", ""],
  ])("%s → %s", (raw, clean) => {
    expect(cleanSelection(raw)).toBe(clean);
  });
});

describe("guessLookupLanguage", () => {
  it("trusts the page's language, region or not", () => {
    expect(guessLookupLanguage("hotel", "cs-CZ", "ru", ["de"])).toBe("cs");
  });
  it("ignores the page's language when the word has letters it does not write", () => {
    expect(guessLookupLanguage("příšera", "en", "ru", ["cs"])).toBe("cs");
  });
});

describe("runQuickLookup", () => {
  it.each([
    ["...", "empty"],
    ["2026", "digits"],
    ["one two three four five six seven", "sentence"],
    ["a".repeat(61), "sentence"],
  ])("rejects %s as %s without an AI call", async (text, reason) => {
    const { deps, generateObject } = setup();
    expect(await runQuickLookup({ user, text }, deps)).toEqual({ status: "rejected", reason });
    expect(generateObject).not.toHaveBeenCalled();
  });

  it("asks a learner without languages to choose them first", async () => {
    const { deps } = setup({ learning: [] });
    expect(await runQuickLookup({ user, text: "kočka" }, deps)).toEqual({ status: "no_languages" });
  });

  it("shows a foreign word in the native language, in one capped call, and shares the answer", async () => {
    const { deps, generateObject, save, logTranslationRequest } = setup();
    generateObject.mockResolvedValue(reply("cs", { ru: "кошка", de: "Katze" }, ["киска", "кошка", "мурка", "кот"]));

    const outcome = await runQuickLookup({ user, text: "„kočka“", pageLang: "cs" }, deps);

    const translations = [{ lang: "ru", text: "кошка", synonyms: ["киска"] }];
    expect(outcome).toEqual({
      status: "done",
      text: "kočka",
      sourceLang: "cs",
      translations,
      savedEntryId: null,
      canSave: true,
    });
    expect(generateObject).toHaveBeenCalledTimes(1);
    expect(generateObject.mock.calls[0]?.[3]).toMatchObject({ hardMaxTokens: 160 });
    expect(save).toHaveBeenCalledWith("kočka", "cs", translations, "");
    expect(logTranslationRequest).toHaveBeenCalledWith(7, "[quickLookup]", "cs", ["ru"], 0);
  });

  it("answers from the learner's own dictionary for free", async () => {
    const own = {
      id: 5,
      translations: [{ targetLangId: 1, text: "кошка", details: { synonyms: [{ text: "киска" }] } }],
    };
    const { deps, generateObject, logTranslationRequest } = setup({ own, used: 50 });

    expect(await runQuickLookup({ user, text: "kočka", pageLang: "cs" }, deps)).toMatchObject({
      status: "done",
      savedEntryId: 5,
      translations: [{ lang: "ru", text: "кошка", synonyms: ["киска"] }],
    });
    expect(generateObject).not.toHaveBeenCalled();
    expect(logTranslationRequest).not.toHaveBeenCalled();
  });

  it("answers from the shared translations even when the day's allowance is spent", async () => {
    const shared = [{ lang: "ru", text: "кошка", synonyms: [] }];
    const { deps, generateObject } = setup({ shared, used: 50 });
    expect(await runQuickLookup({ user, text: "kočka", pageLang: "cs" }, deps)).toMatchObject({
      status: "done",
      translations: shared,
    });
    expect(generateObject).not.toHaveBeenCalled();
  });

  it("shows a word of the learner's own language in every language they learn", async () => {
    const { deps, generateObject } = setup();
    generateObject.mockResolvedValue(reply("ru", { cs: "kočka", de: "Katze" }));
    expect(await runQuickLookup({ user, text: "кошка", pageLang: "ru" }, deps)).toMatchObject({
      sourceLang: "ru",
      translations: [
        { lang: "cs", text: "kočka" },
        { lang: "de", text: "Katze" },
      ],
    });
  });

  it("keeps the page's language when the word exists there, whatever else it could be", async () => {
    const { deps, generateObject, save } = setup();
    generateObject.mockResolvedValue({ ...reply("fr", { ru: "лес" }), fits: true });
    expect(await runQuickLookup({ user, text: "les", pageLang: "cs" }, deps)).toMatchObject({ sourceLang: "cs" });
    expect(save).toHaveBeenCalledWith("les", "cs", expect.anything(), "");
  });

  it("shares under the language the model named, not the page's", async () => {
    const { deps, generateObject, save } = setup();
    generateObject.mockResolvedValue(reply("cs", { ru: "кот" }));
    expect(await runQuickLookup({ user, text: "kocour", pageLang: "en" }, deps)).toMatchObject({ sourceLang: "cs" });
    expect(save).toHaveBeenCalledWith("kocour", "cs", expect.anything(), "");
  });

  it("finds a known answer without a hint of the language, before asking the AI", async () => {
    const { deps, generateObject } = setup({ used: 999 });
    const shared = [{ lang: "ru", text: "окно", synonyms: [] }];
    vi.mocked(deps.quickTranslations.find).mockImplementation(async (_text, source) => (source === "de" ? shared : []));
    expect(await runQuickLookup({ user, text: "Fenster" }, deps)).toMatchObject({
      status: "done",
      sourceLang: "de",
      translations: shared,
    });
    expect(generateObject).not.toHaveBeenCalled();
  });

  it("does not believe a language the word is not written in", async () => {
    const { deps, generateObject, save } = setup();
    generateObject.mockResolvedValue(reply("ru", { ru: "окно" }));
    expect(await runQuickLookup({ user, text: "okno" }, deps)).toMatchObject({
      sourceLang: "cs",
      translations: [{ lang: "ru", text: "окно" }],
    });
    expect(generateObject.mock.calls[0]?.[0]).toContain("most likely Czech or German");
    expect(save).toHaveBeenCalledWith("okno", "cs", expect.anything(), "");
  });

  it("asks once more, and only once, when the word proves to be the learner's own language", async () => {
    const { deps, generateObject, save } = setup();
    generateObject
      .mockResolvedValueOnce(reply("ru", { ru: "кошка" }))
      .mockResolvedValueOnce(reply("ru", { cs: "kočka", de: "Katze" }));
    expect(await runQuickLookup({ user, text: "кошка", pageLang: "uk" }, deps)).toMatchObject({
      sourceLang: "ru",
      translations: [{ lang: "cs" }, { lang: "de" }],
    });
    expect(save).toHaveBeenCalledTimes(1);

    generateObject.mockReset();
    generateObject.mockResolvedValueOnce(reply("ru", { ru: "x" })).mockResolvedValueOnce(reply("uk", { cs: "x" }));
    expect(await runQuickLookup({ user, text: "кошка", pageLang: "uk" }, deps)).toEqual({ status: "unknown_word" });
    expect(generateObject).toHaveBeenCalledTimes(2);
  });

  it("says so when the text means nothing, and shares nothing", async () => {
    const { deps, generateObject, save } = setup();
    generateObject.mockResolvedValue({ fits: false, textLang: "", real: false, lookups: [] });
    expect(await runQuickLookup({ user, text: "xqzt" }, deps)).toEqual({ status: "unknown_word" });
    expect(save).not.toHaveBeenCalled();
  });

  it("shows a word whose language the dictionary cannot hold, but does not offer to save it", async () => {
    const { deps, generateObject } = setup();
    generateObject.mockResolvedValue(reply("xx", { ru: "слово" }));
    expect(await runQuickLookup({ user, text: "wort" }, deps)).toMatchObject({ status: "done", canSave: false });
  });

  it("still answers when sharing the answer fails", async () => {
    const { deps, generateObject, save } = setup();
    generateObject.mockResolvedValue(reply("cs", { ru: "кошка" }));
    save.mockRejectedValue(new Error("db down"));
    expect(await runQuickLookup({ user, text: "kočka" }, deps)).toMatchObject({ status: "done" });
  });

  it("stops at the plan's daily allowance", async () => {
    const { deps, generateObject } = setup({ used: 50 });
    expect(await runQuickLookup({ user, text: "kočka" }, deps)).toMatchObject({ status: "limit", limit: 30 });
    expect(generateObject).not.toHaveBeenCalled();
  });
});

describe("runQuickLookup in a sentence", () => {
  const context = "Every pod gets  its own IP address.";
  const plain = [{ lang: "ru", text: "стручок", synonyms: [] }];
  const bareOnly = async (_text: string, _source: string, _langs: readonly string[], key: string) =>
    key === "" ? plain : [];

  it("asks for the meaning the word has there, and shares it for that sentence only", async () => {
    const { deps, generateObject, save } = setup();
    vi.mocked(deps.quickTranslations.find).mockImplementation(bareOnly);
    generateObject.mockResolvedValue({ ...reply("en", { ru: "под" }), fits: true });
    expect(await runQuickLookup({ user, text: "pod", pageLang: "en", context }, deps)).toMatchObject({
      translations: [{ text: "под" }],
    });
    expect(generateObject.mock.calls[0]?.[0]).toContain('"Every pod gets its own IP address."');
    const key = save.mock.calls[0]?.[3];
    expect(key).toMatch(/^[0-9a-f]{32}$/);
    expect(deps.quickTranslations.find).toHaveBeenCalledWith("pod", "en", ["ru"], key);
  });

  it("does not take the learner's saved meaning for this one, but knows the word is saved", async () => {
    const own = { id: 5, translations: [{ targetLangId: 1, text: "стручок", details: null }] };
    const { deps, generateObject } = setup({ own });
    generateObject.mockResolvedValue({ ...reply("en", { ru: "под" }), fits: true });
    expect(await runQuickLookup({ user, text: "pod", pageLang: "en", context }, deps)).toMatchObject({
      savedEntryId: null,
      translations: [{ text: "под" }],
    });
    // "en" is not among the stub's stored languages; a stored one finds the entry.
    generateObject.mockResolvedValue({ ...reply("cs", { ru: "банк" }), fits: true });
    expect(
      await runQuickLookup({ user, text: "banka", pageLang: "cs", context: "Ta banka stojí u řeky." }, deps),
    ).toMatchObject({ savedEntryId: 5, translations: [{ text: "банк" }] });
  });

  it("falls back to the bare word's answer when the day's allowance is spent", async () => {
    const { deps, generateObject } = setup({ used: 30 });
    vi.mocked(deps.quickTranslations.find).mockImplementation(bareOnly);
    expect(await runQuickLookup({ user, text: "pod", pageLang: "en", context }, deps)).toMatchObject({
      status: "done",
      translations: plain,
    });
    expect(generateObject).not.toHaveBeenCalled();
  });

  it.each([
    "pod",
    "pod.",
    "Some other sentence without the word.",
    "   ",
  ])("ignores %j as a sentence", async (empty) => {
    const { deps } = setup({ shared: plain });
    await runQuickLookup({ user, text: "pod", pageLang: "en", context: empty }, deps);
    expect(deps.quickTranslations.find).toHaveBeenCalledWith("pod", "en", ["ru"], "");
  });
});

describe("quickLookupLimit", () => {
  const config = { dailyByPlan: { free: 50, pro: 1_000_000, unlimited: null } };
  it.each([
    ["free", "product", 50],
    ["plus", "product", 0],
    ["pro", "product", QUICK_LOOKUP_DAILY_CEILING],
    ["unlimited", "product", QUICK_LOOKUP_DAILY_CEILING],
    ["free", "admin", QUICK_LOOKUP_DAILY_CEILING],
  ] as const)("%s / %s → %i", (subscriptionPlan, audienceGroup, limit) => {
    expect(quickLookupLimit({ id: 1, subscriptionPlan, audienceGroup }, config)).toBe(limit);
  });
});

describe("spentAllowance for a person the extension was opened for", () => {
  const gift = (count?: number) => ({
    features: ["extension"],
    limits: count === undefined ? null : { extension: { count, window: "day" as const } },
  });
  const other = { features: ["etymology"], limits: null };
  const today = { start: new Date(0), end: new Date(1) };
  // Free gives 30 a day in the default config, Plus 150.
  it.each([
    ["free", 30, [gift(100)], null],
    ["free", 100, [gift(100)], 100],
    ["free", 40, [gift(40), gift(60)], null],
    ["free", 60, [gift(40), gift(60)], 60],
    ["free", 30, [gift(10)], 30],
    ["plus", 150, [gift(100)], 150],
    ["free", EXTENSION_GRANT_DAILY - 1, [gift()], null],
    ["free", EXTENSION_GRANT_DAILY, [gift()], EXTENSION_GRANT_DAILY],
    ["free", QUICK_LOOKUP_DAILY_CEILING, [gift(1_000_000)], QUICK_LOOKUP_DAILY_CEILING],
    ["free", 30, [other], 30],
  ] as const)("%s, %i used, %j → stops at %s", async (subscriptionPlan, used, grants, stopsAt) => {
    const counted = { countRequestsInWindow: vi.fn().mockResolvedValue(used) };
    const opened = { listOpenGrants: vi.fn().mockResolvedValue(grants) };
    const spent = await spentAllowance(
      counted,
      { ...user, subscriptionPlan },
      DEFAULT_QUICK_LOOKUP_CONFIG,
      today,
      opened,
    );
    expect(spent?.limit ?? null).toBe(stopsAt);
  });

  it("is not asked about while the plan's own number lasts", async () => {
    const counted = { countRequestsInWindow: vi.fn().mockResolvedValue(3) };
    const opened = { listOpenGrants: vi.fn() };
    expect(await spentAllowance(counted, user, DEFAULT_QUICK_LOOKUP_CONFIG, today, opened)).toBeNull();
    expect(opened.listOpenGrants).not.toHaveBeenCalled();
  });
});
