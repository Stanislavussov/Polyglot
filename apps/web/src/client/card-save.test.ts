/**
 * Saving a shown card:
 * - Save and Remove show as done at once; a refusal is taken back and said out loud;
 * - the answer belongs to its own word, even when another card is on screen by then;
 * - a signed card too old to save says so, so the page can offer a fresh one.
 */

import { describe, expect, it, vi } from "vitest";
import { ApiError } from "../lib/api-error";
import type { TranslateResult } from "../lib/types";
import { createCardSave } from "./card-save";

const card = (original: string) =>
  ({ original, sourceLang: "de", savedEntryId: null, saveToken: `token ${original}` }) as TranslateResult;

function setUp(first = card("Hund")) {
  const page = { shown: first };
  const api = {
    dictionaries: vi.fn(),
    placeEntry: vi.fn(),
    removeEntry: vi.fn(async () => undefined),
    restoreEntry: vi.fn(async () => undefined),
    saveTranslation: vi.fn(async () => ({ entryId: 7 })),
  };
  const toasts = { done: vi.fn(), failure: vi.fn() };
  const onExpired = vi.fn();
  const onChanged = vi.fn((changed: TranslateResult, savedEntryId: number) => {
    if (page.shown.original === changed.original) page.shown = { ...page.shown, savedEntryId };
  });
  const saving = createCardSave(
    { api, toasts, haptics: { play: vi.fn() }, language: { t: (key) => key } },
    { current: () => page.shown, onChanged, onExpired },
  );
  return { page, api, toasts, onExpired, onChanged, saving };
}

describe("createCardSave", () => {
  it("shows the word saved before the server answers, then keeps its entry", async () => {
    const { page, api, saving } = setUp();
    let answer: (value: { entryId: number }) => void = () => undefined;
    api.saveTranslation.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const done = saving.save();
    expect([saving.state(), saving.pending()]).toEqual(["saved", true]);
    answer({ entryId: 7 });
    await done;
    expect(saving.pending()).toBe(false);
    expect(page.shown.savedEntryId).toBe(7);
  });

  it("takes a refused save back and says so", async () => {
    const { api, saving, toasts, onExpired } = setUp();
    api.saveTranslation.mockRejectedValue(new ApiError(500, {}));
    await saving.save();
    expect(saving.state()).toBe("unsaved");
    expect(toasts.failure).toHaveBeenCalledOnce();
    expect(onExpired).not.toHaveBeenCalled();
  });

  it("asks for a fresh card when this one is too old", async () => {
    const { api, saving, onExpired } = setUp();
    api.saveTranslation.mockRejectedValue(new ApiError(403, {}));
    await saving.save();
    expect(onExpired).toHaveBeenCalledOnce();
  });

  it("never marks the word that took the saved one's place", async () => {
    const { page, saving } = setUp();
    const first = page.shown;
    const done = saving.save();
    page.shown = card("Katze");
    expect(saving.state()).toBe("unsaved");
    await done;
    expect(saving.state()).toBe("unsaved");
    expect(page.shown.savedEntryId).toBeNull();
    page.shown = first;
    expect(saving.state()).toBe("saved");
  });

  it("removes and brings back a saved word", async () => {
    const { saving, onChanged } = setUp({ ...card("Hund"), savedEntryId: 7 });
    await saving.setSaved(false);
    expect(saving.state()).toBe("removed");
    expect(onChanged).toHaveBeenLastCalledWith(expect.anything(), 7, false);
    await saving.setSaved(true);
    expect(saving.state()).toBe("saved");
    expect(onChanged).toHaveBeenLastCalledWith(expect.anything(), 7, true);
  });
});
