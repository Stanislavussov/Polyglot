/**
 * Saving a shown card:
 * - Save and Remove show as done at once; a refusal is taken back and said out loud;
 * - the answer belongs to its own word, even when another card is on screen by then;
 * - a signed card too old to save says so, so the page can offer a fresh one.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { api } from "../platform/api";
import { toastFailure } from "../vue/toast";
import { ApiError } from "./api-error";
import type { TranslateResult } from "./types";
import { useCardSave } from "./use-card-save";

vi.mock("../vue/toast", () => ({ toast: vi.fn(), toastFailure: vi.fn() }));
vi.mock("../platform/haptics", () => ({ haptic: vi.fn() }));
vi.mock("vue", async (original) => ({ ...(await original<typeof import("vue")>()), onMounted: vi.fn() }));

const card = (original: string) =>
  ({ original, sourceLang: "de", savedEntryId: null, saveToken: `token ${original}` }) as TranslateResult;

function setUp() {
  const shown = ref<TranslateResult | null>(card("Hund"));
  const onExpired = vi.fn();
  const onChanged = vi.fn();
  return { shown, onExpired, onChanged, saving: useCardSave({ current: () => shown.value, onChanged, onExpired }) };
}

beforeEach(() => {
  vi.restoreAllMocks();
  vi.mocked(toastFailure).mockClear();
});

describe("useCardSave", () => {
  it("shows the word saved before the server answers, then keeps its entry", async () => {
    const { shown, saving } = setUp();
    let answer: (value: { entryId: number }) => void = () => undefined;
    vi.spyOn(api, "saveTranslation").mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const done = saving.save();
    expect(saving.state.value).toBe("saved");
    expect(saving.pending.value).toBe(true);
    answer({ entryId: 7 });
    await done;
    expect(saving.pending.value).toBe(false);
    expect(shown.value?.savedEntryId).toBe(7);
  });

  it("takes a refused save back and says so", async () => {
    const { saving, onExpired } = setUp();
    vi.spyOn(api, "saveTranslation").mockRejectedValue(new ApiError(500, {}));
    await saving.save();
    expect(saving.state.value).toBe("unsaved");
    expect(toastFailure).toHaveBeenCalledOnce();
    expect(onExpired).not.toHaveBeenCalled();
  });

  it("asks for a fresh card when this one is too old", async () => {
    const { saving, onExpired } = setUp();
    vi.spyOn(api, "saveTranslation").mockRejectedValue(new ApiError(403, {}));
    await saving.save();
    expect(onExpired).toHaveBeenCalledOnce();
  });

  it("never marks the word that took the saved one's place", async () => {
    const { shown, saving } = setUp();
    const first = shown.value;
    vi.spyOn(api, "saveTranslation").mockResolvedValue({ entryId: 7 });
    const done = saving.save();
    shown.value = card("Katze");
    expect(saving.state.value).toBe("unsaved");
    await done;
    expect(saving.state.value).toBe("unsaved");
    expect(shown.value.savedEntryId).toBeNull();
    shown.value = first;
    expect(saving.state.value).toBe("saved");
  });

  it("removes and brings back a saved word", async () => {
    const { shown, saving, onChanged } = setUp();
    shown.value = { ...card("Hund"), savedEntryId: 7 };
    vi.spyOn(api, "removeEntry").mockResolvedValue(undefined);
    vi.spyOn(api, "restoreEntry").mockResolvedValue(undefined);
    await saving.setSaved(false);
    expect(saving.state.value).toBe("removed");
    expect(onChanged).toHaveBeenLastCalledWith(expect.anything(), null);
    await saving.setSaved(true);
    expect(saving.state.value).toBe("saved");
    expect(onChanged).toHaveBeenLastCalledWith(expect.anything(), 7);
  });
});
