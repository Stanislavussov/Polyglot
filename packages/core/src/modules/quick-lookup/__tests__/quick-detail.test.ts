/**
 * Spec — the sections of the extension's card beyond the translation (Task 94).
 *
 * Layout: 1. an untouched card opens the translation, offers meaning, "what is it" and etymology
 *    behind buttons, and hides the rest. 2. A saved layout keeps its order; what it does not know
 *    comes last and off; junk and repeats are dropped.
 * Answers: 3. in the reader's own language, from the shared answers first, then one AI call that
 *    draws on the same daily allowance as translations. 4. Etymology needs the plan that includes it.
 *    5. "What is it" without a sentence: the word's own article, free, else the AI. In a sentence: the
 *    AI says what is meant there and names the article; the encyclopedia confirms it or it is dropped.
 *    6. Anything that is not a word is refused before a cent is spent.
 */
import { describe, expect, it, vi } from "vitest";
import { arrangeLookupSections } from "../lookup-sections.js";
import { type QuickDetailDeps, runQuickDetail } from "../quick-detail.service.js";
import { DEFAULT_QUICK_LOOKUP_CONFIG } from "../quick-lookup-config.js";

const user = { id: 7, audienceGroup: "product" as const, subscriptionPlan: "free" as const };
const ARTICLE = {
  title: "Kubernetes",
  summary: "Система оркестровки.",
  url: "https://ru.wikipedia.org/wiki/Kubernetes",
};

function setup(options: { used?: number; features?: string[]; shared?: unknown } = {}) {
  const generateObject = vi.fn().mockResolvedValue({ understood: true, detailLines: ["Ответ."], wikiTitle: "" });
  const find = vi.fn().mockResolvedValue(null);
  const save = vi.fn().mockResolvedValue(undefined);
  const logTranslationRequest = vi.fn().mockResolvedValue(1);
  const deps = {
    settings: { getQuickLookupConfig: async () => DEFAULT_QUICK_LOOKUP_CONFIG },
    translationRequests: { countRequestsInWindow: async () => options.used ?? 0, logTranslationRequest },
    users: { getSettings: async () => ({ nativeLang: "ru", learningLangs: ["en"] }) },
    featureAccess: { listFeatures: async () => new Set(options.features ?? []) },
    grants: { listOpenGrants: async () => [] },
    quickDetails: { find: vi.fn().mockResolvedValue(options.shared ?? null), save },
    encyclopedia: { find },
    ai: { generateObject },
    logEvent: vi.fn(),
  } as unknown as QuickDetailDeps;
  return { deps, generateObject, find, save, logTranslationRequest };
}

describe("arrangeLookupSections", () => {
  it("starts with the translation open and three sections behind buttons", () => {
    const shown = arrangeLookupSections(null).filter(({ mode }) => mode !== "off");
    expect(shown).toEqual([
      { id: "translation", mode: "auto" },
      { id: "meaning", mode: "tap" },
      { id: "about", mode: "tap" },
      { id: "etymology", mode: "tap" },
    ]);
  });

  it("keeps the learner's order, drops junk and repeats, adds what is new switched off", () => {
    const arranged = arrangeLookupSections([
      { id: "etymology", mode: "auto" },
      { id: "horoscope", mode: "auto" },
      { id: "translation", mode: "tap" },
      { id: "etymology", mode: "off" },
      { id: "usage", mode: "loud" },
    ]);
    expect(arranged.slice(0, 2)).toEqual([
      { id: "etymology", mode: "auto" },
      { id: "translation", mode: "tap" },
    ]);
    expect(arranged).toHaveLength(7);
    expect(arranged.slice(2).every(({ mode }) => mode === "off")).toBe(true);
  });
});

describe("runQuickDetail", () => {
  const word = { user, text: "okno", sourceLang: "cs", section: "meaning" as const };

  it("answers in the reader's language with one AI call, counts it and shares it", async () => {
    const { deps, generateObject, save, logTranslationRequest } = setup();
    expect(await runQuickDetail(word, deps)).toEqual({ status: "done", lang: "ru", lines: ["Ответ."], article: null });
    expect(generateObject.mock.calls[0]?.[0]).toContain("definition in Russian");
    expect(logTranslationRequest).toHaveBeenCalledWith(7, "[quickLookup]", "cs", ["ru"], 0);
    expect(save).toHaveBeenCalledWith(
      { text: "okno", sourceLang: "cs", section: "meaning", lang: "ru", contextKey: "" },
      { lines: ["Ответ."], article: null },
    );
  });

  it("answers from what another reader got, even when the allowance is spent", async () => {
    const { deps, generateObject } = setup({ used: 999, shared: { lines: ["Готово."], article: null } });
    expect(await runQuickDetail(word, deps)).toMatchObject({ status: "done", lines: ["Готово."] });
    expect(generateObject).not.toHaveBeenCalled();
  });

  it("stops at the daily allowance it shares with translations", async () => {
    const { deps, generateObject } = setup({ used: 30 });
    expect(await runQuickDetail(word, deps)).toMatchObject({ status: "limit", limit: 30 });
    expect(generateObject).not.toHaveBeenCalled();
  });

  it("gives etymology only to a plan that includes it, shared answer or not", async () => {
    const etymology = { ...word, section: "etymology" as const };
    const free = setup({ shared: { lines: ["x"], article: null } });
    expect(await runQuickDetail(etymology, free.deps)).toEqual({ status: "locked" });
    const paid = setup({ features: ["etymology"] });
    expect(await runQuickDetail(etymology, paid.deps)).toMatchObject({ status: "done" });
  });

  it("tells what a bare word is from its article, without the AI", async () => {
    const { deps, generateObject, find, logTranslationRequest } = setup({ used: 999 });
    find.mockResolvedValue(ARTICLE);
    const outcome = await runQuickDetail({ ...word, text: "Kubernetes", sourceLang: "en", section: "about" }, deps);
    expect(outcome).toMatchObject({ status: "done", lines: [], article: ARTICLE });
    expect(find).toHaveBeenCalledWith("Kubernetes", "en", "ru");
    expect(generateObject).not.toHaveBeenCalled();
    expect(logTranslationRequest).not.toHaveBeenCalled();
  });

  it("keeps the link when the article is not in the reader's language, and lets the AI tell it", async () => {
    const { deps, find } = setup();
    const foreign = { ...ARTICLE, summary: null };
    find.mockResolvedValueOnce(foreign);
    expect(await runQuickDetail({ ...word, section: "about" }, deps)).toMatchObject({
      lines: ["Ответ."],
      article: foreign,
    });
  });

  it("in a sentence, looks up the article of the thing meant there, not of the word", async () => {
    const { deps, generateObject, find, save } = setup();
    generateObject.mockResolvedValue({ understood: true, detailLines: ["Под."], wikiTitle: "Kubernetes" });
    find.mockResolvedValue(ARTICLE);
    const context = "Every pod gets its own IP address.";
    const outcome = await runQuickDetail({ user, text: "pod", sourceLang: "en", section: "about", context }, deps);
    expect(outcome).toMatchObject({ lines: ["Под."], article: ARTICLE });
    expect(find.mock.calls).toEqual([["Kubernetes", "en", "ru"]]);
    expect(JSON.stringify(save.mock.calls)).not.toContain("IP address");
  });

  it("drops an article the encyclopedia does not have", async () => {
    const { deps, generateObject } = setup();
    generateObject.mockResolvedValue({ understood: true, detailLines: ["Ответ."], wikiTitle: "Made up" });
    expect(await runQuickDetail({ ...word, section: "about" }, deps)).toMatchObject({ article: null });
  });

  it.each([
    ["2026", "cs", { status: "rejected", reason: "digits" }],
    ["one two three four five six seven", "en", { status: "rejected", reason: "sentence" }],
    ["okno", "../x", { status: "unknown_word" }],
    ["okno", "ru", { status: "unknown_word" }],
  ])("refuses %s as %s before asking anyone", async (text, sourceLang, expected) => {
    const { deps, generateObject } = setup();
    expect(await runQuickDetail({ ...word, text, sourceLang }, deps)).toEqual(expected);
    expect(generateObject).not.toHaveBeenCalled();
  });

  it("says so when the text means nothing, and shares nothing", async () => {
    const { deps, generateObject, save } = setup();
    generateObject.mockResolvedValue({ understood: false, detailLines: [], wikiTitle: "" });
    expect(await runQuickDetail(word, deps)).toEqual({ status: "unknown_word" });
    expect(save).not.toHaveBeenCalled();
  });
});
