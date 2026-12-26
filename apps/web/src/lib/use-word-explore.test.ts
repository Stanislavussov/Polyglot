/**
 * Spec — what every word card offers beyond the word: etymology, the mentor and (on a fresh translation) clarify.
 * One composition for the translate card, the dictionary (row, dialog, "Ask" page), review, expressions and picked
 * words, so no card lacks an action another one has.
 *
 * 1. Every card offers the mentor; an eligible one offers its etymology; only a card that can be swapped for a fresh
 *    translation offers clarify. A list row sends the mentor to its own page instead of opening it under the card.
 * 2. A saved word asks by its entry (the server keeps the etymology and reads the card); an unsaved card sends itself.
 *    A saved etymology shows without a request.
 * 3. The mentor's answer joins the thread; a failure leaves the thread as it was and says why, the same everywhere.
 * 4. A paid feature the plan lacks wears its lock in the menu; asked for, it hands its id to the place, with no request,
 *    no notice and nothing opened. A refusal from the server ends the same way. What was already saved still opens.
 * 5. Another card starts clean: no thread, no answer, no notice from the previous one.
 * 6. A saved word, or a card the server signed, can go to a friend; a card it cannot vouch for has no such action.
 * 7. Nothing is sent while a request is on its way.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import { ApiError } from "../platform/api";
import { me } from "../vue/me";
import { wordToShare } from "./share-word";
import type { Me, TranslateResult } from "./types";
import type { ExploreEntry } from "./use-word-explore";

const api = vi.hoisted(() => ({
  etymology: vi.fn(),
  entryEtymology: vi.fn(),
  mentor: vi.fn(),
  entryMentor: vi.fn(),
  translate: vi.fn(),
}));
vi.mock("../platform/api", async (actual) => ({ ...(await actual<typeof import("../platform/api")>()), api }));
vi.mock("../vue/i18n", () => ({ t: (key: string) => key }));
vi.mock("../vue/settings", () => ({ isOwnLanguage: () => true }));

const { etymologyEligible, exploreNotice, useWordExplore } = await import("./use-word-explore");

function card(overrides: Partial<TranslateResult> = {}): TranslateResult {
  return {
    original: "casa",
    sourceLang: "es",
    targetLangs: ["en"],
    sentence: false,
    emoji: null,
    nativeMeaning: null,
    unverified: false,
    correction: null,
    sourceUsage: null,
    translations: [],
    savedEntryId: null,
    inputType: "word",
    etymologyEligible: true,
    ...overrides,
  };
}

const entry: ExploreEntry = {
  id: 7,
  original: "casa",
  sourceLang: "es",
  inputType: "word",
  etymology: null,
  etymologyEligible: true,
};

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset();
  me.value = null;
});

describe("actions", () => {
  it("offers clarify, the mentor and the etymology on a fresh translation", () => {
    const explore = useWordExplore(() => ({ kind: "card", card: card() }), { onReplace: () => {} });
    expect(explore.actions.value.map((action) => action.key)).toEqual(["clarify", "mentor", "etymology"]);
  });

  it("offers the mentor, the etymology and sending to a friend on a saved word, without clarify", () => {
    const explore = useWordExplore(() => ({ kind: "entry", entry }));
    expect(explore.actions.value.map((action) => action.key)).toEqual(["mentor", "etymology", "share"]);
  });

  it("sends an unsaved card to a friend by its signed token, never by its text", () => {
    const explore = useWordExplore(() => ({ kind: "card", card: card({ saveToken: "signed" }) }));
    explore.actions.value.find((action) => action.key === "share")?.onSelect?.();
    expect(wordToShare.value).toEqual({ text: "casa", word: { saveToken: "signed" } });
  });

  it("leaves the etymology out when the word has none to tell", () => {
    const explore = useWordExplore(() => ({ kind: "card", card: card({ etymologyEligible: false }) }));
    expect(explore.actions.value.map((action) => action.key)).toEqual(["mentor"]);
  });

  it("names the menu after what the card holds", () => {
    expect(useWordExplore(() => ({ kind: "card", card: card({ inputType: "phrase" }) })).menuLabel.value).toBe(
      "web.explore.phrase",
    );
    expect(useWordExplore(() => ({ kind: "card", card: card({ sentence: true }) })).menuLabel.value).toBe(
      "web.explore.sentence",
    );
    expect(useWordExplore(() => ({ kind: "entry", entry })).menuLabel.value).toBe("web.explore.word");
  });
});

describe("etymology", () => {
  it("asks for a saved word by its entry", async () => {
    api.entryEtymology.mockResolvedValue({ etymology: "From Latin casa." });
    const explore = useWordExplore(() => ({ kind: "entry", entry }));
    expect(await explore.loadEtymology()).toBe(true);
    expect(api.entryEtymology).toHaveBeenCalledWith(7);
    expect(explore.etymology.value).toBe("From Latin casa.");
    expect(explore.etymologyOpen.value).toBe(true);
  });

  it("asks for an unsaved card by its word", async () => {
    api.etymology.mockResolvedValue({ etymology: "From Latin." });
    const explore = useWordExplore(() => ({ kind: "card", card: card({ inputType: "phrase", original: "de nada" }) }));
    await explore.loadEtymology();
    expect(api.etymology).toHaveBeenCalledWith({ original: "de nada", sourceLang: "es", inputType: "phrase" });
  });

  it("shows a saved etymology without asking", async () => {
    const explore = useWordExplore(() => ({ kind: "entry", entry: { ...entry, etymology: "Saved." } }));
    expect(explore.etymology.value).toBe("Saved.");
    await explore.loadEtymology();
    expect(api.entryEtymology).not.toHaveBeenCalled();
  });

  it("says its notice beside the etymology, and the mentor's in the panel", async () => {
    api.etymology.mockRejectedValue(new Error("boom"));
    const explore = useWordExplore(() => ({ kind: "card", card: card() }));
    await explore.loadEtymology();
    expect(explore.noticeAt.value).toBe("etymology");
    explore.open("mentor");
    expect(explore.noticeAt.value).toBe("panel");
  });
});

describe("mentor", () => {
  it("asks about a saved word by its entry and keeps the thread", async () => {
    api.entryMentor.mockResolvedValue({ question: "Why?", answer: "Because." });
    const explore = useWordExplore(() => ({ kind: "entry", entry }));
    expect(await explore.ask("Why?")).toBe(true);
    expect(api.entryMentor).toHaveBeenCalledWith(7, { question: "Why?", history: [] });
    expect(explore.thread.value).toEqual([
      { role: "user", content: "Why?" },
      { role: "assistant", content: "Because." },
    ]);

    api.entryMentor.mockResolvedValue({ question: "And?", answer: "So." });
    await explore.ask("And?");
    expect(api.entryMentor).toHaveBeenLastCalledWith(7, {
      question: "And?",
      history: explore.thread.value.slice(0, 2),
    });
  });

  it("asks an unsaved card to be explained, with its etymology once known", async () => {
    api.etymology.mockResolvedValue({ etymology: "Old." });
    api.mentor.mockResolvedValue({ question: "Explain casa", answer: "A house." });
    const shown = card();
    const explore = useWordExplore(() => ({ kind: "card", card: shown }));
    await explore.loadEtymology();
    await explore.ask(null);
    expect(api.mentor).toHaveBeenCalledWith({ card: shown, explain: true, etymology: "Old.", history: [] });
    expect(explore.thread.value[0]).toEqual({ role: "user", content: "Explain casa" });
  });

  it("explains a saved word without a typed question", async () => {
    api.entryMentor.mockResolvedValue({ question: "Explain casa", answer: "A house." });
    await useWordExplore(() => ({ kind: "entry", entry })).ask(null);
    expect(api.entryMentor).toHaveBeenCalledWith(7, { history: [] });
  });

  it("keeps the thread and says why when the mentor fails", async () => {
    api.entryMentor.mockRejectedValue(new ApiError(429, { code: "mentor_limit", limit: 5 }));
    const explore = useWordExplore(() => ({ kind: "entry", entry }));
    expect(await explore.ask("Why?")).toBe(false);
    expect(explore.thread.value).toEqual([]);
    expect(explore.notice.value.errorKey).toBe("web.explore.mentorLimit");
  });

  it("sends nothing blank and nothing while a question is on its way", async () => {
    let answer: (value: unknown) => void = () => {};
    api.entryMentor.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const explore = useWordExplore(() => ({ kind: "entry", entry }));
    expect(await explore.ask("   ")).toBe(false);
    const first = explore.ask("Why?");
    expect(await explore.ask("Again?")).toBe(false);
    answer({ question: "Why?", answer: "A." });
    await first;
    expect(api.entryMentor).toHaveBeenCalledTimes(1);
  });
});

describe("a feature the plan lacks", () => {
  const closed = { clarification: false, mentor: false, etymology: false };

  it("hands its id to the place without a request, and opens nothing", async () => {
    const onLocked = vi.fn();
    const locked = card({ features: closed });
    const explore = useWordExplore(() => ({ kind: "card", card: locked }), { onReplace: () => {}, onLocked });
    expect(explore.actions.value.map((action) => action.locked)).toEqual([true, true, true]);
    for (const action of explore.actions.value) action.onSelect?.();
    expect(await explore.ask("Why?")).toBe(false);
    expect(onLocked.mock.calls).toEqual([["clarification"], ["mentor"], ["etymology"], ["mentor"]]);
    expect(api.etymology).not.toHaveBeenCalled();
    expect(api.mentor).not.toHaveBeenCalled();
    expect(explore.etymologyOpen.value).toBe(false);
    expect(explore.panel.value).toBeNull();
    expect(explore.revealed.value).toBeNull();
  });

  it("drops a lock an old card kept once the plan has opened the feature", async () => {
    me.value = { access: { mentor: "locked", etymology: "ok" } } as Me;
    api.etymology.mockResolvedValue({ etymology: "From Latin." });
    const onLocked = vi.fn();
    const kept = card({ features: closed });
    const explore = useWordExplore(() => ({ kind: "card", card: kept }), { onLocked });
    expect(explore.gateOf("mentor").gem).toBe(true);
    expect(explore.gateOf("etymology").gem).toBe(false);
    expect(await explore.loadEtymology()).toBe(true);
    expect(onLocked).not.toHaveBeenCalled();
  });

  it("knows a saved word's locks from the learner's plan", () => {
    me.value = { access: { mentor: "locked", etymology: "ok" } } as Me;
    const explore = useWordExplore(() => ({ kind: "entry", entry }));
    expect(explore.gateOf("mentor").gem).toBe(true);
    expect(explore.gateOf("etymology").gem).toBe(false);
  });

  it("ends the same way when only the server knew", async () => {
    const onLocked = vi.fn();
    api.entryEtymology.mockRejectedValue(new ApiError(403, { code: "feature_locked", feature: "etymology" }));
    const explore = useWordExplore(() => ({ kind: "entry", entry }), { onLocked });
    expect(await explore.loadEtymology()).toBe(false);
    expect(onLocked).toHaveBeenCalledWith("etymology");
    expect(explore.etymologyOpen.value).toBe(false);
    expect(explore.notice.value).toEqual({ limit: null, errorKey: null, errorParams: {} });
  });

  it("still opens an etymology saved while the plan had it", async () => {
    me.value = { access: { etymology: "locked" } } as Me;
    const onLocked = vi.fn();
    const explore = useWordExplore(() => ({ kind: "entry", entry: { ...entry, etymology: "Saved." } }), { onLocked });
    await explore.loadEtymology();
    expect(explore.etymologyOpen.value).toBe(true);
    expect(onLocked).not.toHaveBeenCalled();
  });
});

describe("clarify", () => {
  it("re-translates with the context and hands the fresh card back", async () => {
    const fresh = card({ original: "casa", translations: [] });
    api.translate.mockResolvedValue(fresh);
    const onReplace = vi.fn();
    const explore = useWordExplore(() => ({ kind: "card", card: card() }), { onReplace });
    explore.clarifyText.value = "  a building ";
    await explore.clarify();
    expect(api.translate).toHaveBeenCalledWith("casa", {
      sourceLang: "es",
      context: "a building",
      clarify: true,
      lazyDetails: true,
    });
    expect(onReplace).toHaveBeenCalledWith(fresh);
  });
});

describe("another card", () => {
  it("starts clean", async () => {
    api.mentor.mockResolvedValue({ question: "q", answer: "a" });
    const shown = ref(card());
    const explore = useWordExplore(() => ({ kind: "card", card: shown.value }));
    await explore.ask("Why?");
    explore.open("mentor");
    shown.value = card({ original: "perro" });
    await nextTick();
    expect(explore.thread.value).toEqual([]);
    expect(explore.panel.value).toBeNull();
  });

  it("keeps the conversation while a keyed card is rebuilt for the same word", async () => {
    api.mentor.mockResolvedValue({ question: "q", answer: "a" });
    const saved = ref(false);
    const explore = useWordExplore(() => ({
      kind: "card",
      card: card({ savedEntryId: saved.value ? 9 : null }),
      key: "pick:1",
    }));
    await explore.ask("Why?");
    saved.value = true;
    await nextTick();
    expect(explore.thread.value).toHaveLength(2);
  });

  it("takes the saved etymology of the next word", async () => {
    const shown = ref({ ...entry });
    const explore = useWordExplore(() => ({ kind: "entry", entry: shown.value }));
    shown.value = { ...entry, id: 8, etymology: "Other." };
    await nextTick();
    expect(explore.etymology.value).toBe("Other.");
  });
});

describe("exploreNotice", () => {
  it.each([
    [
      new ApiError(429, { code: "limit", reason: "daily_ceiling", resetAt: "x" }),
      { limit: { reason: "daily_ceiling", resetAt: "x" } },
    ],
    [new ApiError(504, {}), { errorKey: "web.translate.timeout" }],
    [new Error("boom"), { errorKey: "web.common.error" }],
  ])("explains %s", (error, expected) => {
    expect(exploreNotice(error)).toMatchObject(expected);
  });
});

describe("etymologyEligible", () => {
  it("tells words and phrases, never a sentence", () => {
    expect(etymologyEligible("phrase")).toBe(true);
    expect(etymologyEligible("word")).toBe(true);
    expect(etymologyEligible("sentence")).toBe(false);
  });
});
