/**
 * Spec — the card template in Settings: the sample card is drawn anew with every change, the latest one wins, and a
 * sample that did not come is said so until the next one.
 */
import { describe, expect, it, vi } from "vitest";
import type { TranslateResult } from "../lib/types";
import { createTemplateEditor } from "./card-template";

const fields = (more = {}) => ({ examples: true, ...more }) as never;

function open(previewTemplate: () => Promise<TranslateResult>) {
  return createTemplateEditor({
    api: {
      template: async () => ({ fields: fields(), custom: false }),
      saveTemplate: async (kept) => ({ fields: kept, custom: true }),
      resetTemplate: vi.fn(),
      previewTemplate,
    },
    settings: { get: () => ({ settings: null }) as never, subscribe: () => () => undefined },
  });
}

describe("createTemplateEditor", () => {
  it("says a sample did not come, and draws the next one", async () => {
    const card = { original: "Hund" } as TranslateResult;
    const preview = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(card);
    const editor = open(preview);
    await editor.template.load();
    await vi.waitFor(() => expect(editor.get().previewFailed).toBe(true));
    await editor.template.change(fields({ examples: false }));
    await vi.waitFor(() => expect(editor.get()).toEqual({ preview: card, previewFailed: false, saved: true }));
  });

  it("keeps the sample of the latest change when an earlier one comes later", async () => {
    let first: (card: TranslateResult) => void = () => undefined;
    const latest = { original: "Katze" } as TranslateResult;
    const preview = vi
      .fn()
      .mockReturnValueOnce(new Promise((resolve) => (first = resolve)))
      .mockResolvedValue(latest);
    const editor = open(preview);
    await editor.template.load();
    await editor.template.change(fields({ examples: false }));
    first({ original: "Hund" } as TranslateResult);
    await vi.waitFor(() => expect(editor.get().preview).toBe(latest));
  });
});
