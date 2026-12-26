/**
 * Spec — a folded row of the translate card fetches its text the first time it is opened.
 *
 * 1. Only a part the card lacks is fetched, with the signed card, and once at a time; two rows load side by side.
 * 2. The answer lands on the card as it is now: a save made meanwhile stays.
 * 3. An answer for a card that has left the screen is dropped.
 * 4. A failure is said in its own row, and opening it again asks again. A card too old to ask with says so.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../lib/api-error";
import type { TranslateResult } from "../lib/types";
import { createCardDetails } from "./card-details";

const api = { cardDetails: vi.fn() };

const translation = (lang: string, usageNote: string | null = null) => ({
  lang,
  text: lang,
  expressionType: null,
  equivalentNote: null,
  usageNote,
  connotationWarning: null,
  alternatives: [],
  synonyms: [],
  examples: [],
});
const answer = (part: string) => ({
  part,
  sourceUsage: null,
  translation: translation(part, `about ${part}`),
  saveToken: `with-${part}`,
});

function setup() {
  const page: { card: TranslateResult; key: number } = {
    key: 1,
    card: {
      original: "дом",
      sourceLang: "ru",
      targetLangs: ["cs", "en"],
      sentence: false,
      emoji: null,
      nativeMeaning: null,
      unverified: false,
      correction: null,
      sourceUsage: null,
      translations: [translation("cs"), translation("en")],
      deferredDetails: ["cs", "en"],
      savedEntryId: null,
      saveToken: "signed",
    },
  };
  const onExpired = vi.fn();
  const details = createCardDetails(
    { api },
    {
      current: () => page.card,
      cardKey: () => page.key,
      onLoaded: (loaded) => {
        page.card = loaded;
      },
      onExpired,
    },
  );
  return { page, onExpired, details };
}

beforeEach(() => api.cardDetails.mockReset().mockImplementation(async (_token: string, part: string) => answer(part)));

describe("createCardDetails", () => {
  it("fetches an opened part once and puts it on the card", async () => {
    const { page, details } = setup();
    const first = details.load("cs");
    expect(details.stateOf("cs")?.busy).toBe(true);
    void details.load("cs");
    await first;
    await details.load("cs");
    expect(api.cardDetails).toHaveBeenCalledExactlyOnceWith("signed", "cs");
    expect(details.stateOf("cs")).toBeUndefined();
    expect(page.card).toMatchObject({ saveToken: "with-cs", deferredDetails: ["en"] });
    expect(page.card.translations.map((item) => item.usageNote)).toEqual(["about cs", null]);
  });

  it("keeps both rows opened together, and a save made meanwhile", async () => {
    const { page, details } = setup();
    const both = Promise.all([details.load("cs"), details.load("en")]);
    page.card = { ...page.card, savedEntryId: 5 };
    await both;
    expect(page.card).toMatchObject({ savedEntryId: 5, deferredDetails: [] });
    expect(page.card.translations.map((item) => item.usageNote)).toEqual(["about cs", "about en"]);
  });

  it("drops an answer for a card that is gone", async () => {
    const { page, details } = setup();
    const loading = details.load("cs");
    page.key = 2;
    await loading;
    expect(page.card.deferredDetails).toEqual(["cs", "en"]);
    expect(details.stateOf("cs")).toEqual({ busy: false, notice: null });
  });

  it("says a failure in its row and asks again when opened again", async () => {
    const { details, onExpired } = setup();
    api.cardDetails.mockRejectedValueOnce(new ApiError(504, { code: "details_failed" }));
    await details.load("cs");
    expect(details.stateOf("cs")?.notice?.errorKey).toBe("web.translate.timeout");
    expect(details.stateOf("en")?.notice).toBeNull();
    expect(onExpired).not.toHaveBeenCalled();
    await details.load("cs");
    expect(details.stateOf("cs")).toBeUndefined();
  });

  it("offers a new translation when the card is too old to ask with", async () => {
    const { details, onExpired } = setup();
    api.cardDetails.mockRejectedValueOnce(new ApiError(403, { code: "invalid_token" }));
    await details.load("cs");
    expect(onExpired).toHaveBeenCalledOnce();
  });
});
