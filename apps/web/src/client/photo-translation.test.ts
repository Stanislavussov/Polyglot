/**
 * Spec — whose word on the language of a photo counts.
 *
 * 1. The AI finds the language. The learner is asked about it the first time a language that is not theirs comes up,
 *    and every time the text could be in several.
 * 2. "Yes" is remembered for that language; a named language is read again as that one, with nothing more to ask.
 * 3. An answer about an earlier photo is dropped. A locked plan opens the plans and is no error.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../lib/api-error";
import type { PhotoTranslation } from "../lib/types";
import { createPhotoTranslation, languageQuestion, photoLanguage } from "./photo-translation";

const jpeg = new Blob();
const photo = (sourceLang: string, otherLangs: string[] = []): PhotoTranslation => ({
  sourceLang,
  otherLangs,
  blocks: [],
});
const send = vi.fn<(jpeg: Blob, from: string | null) => Promise<PhotoTranslation>>();
const kept = new Map<string, string>();
const open = (onLocked = vi.fn()) =>
  createPhotoTranslation(
    {
      api: { photoTranslate: send },
      settings: { isOwnLanguage: (code) => code === "cs" || code === "ru" },
      storage: { get: (key) => kept.get(key) ?? null, set: (key, value) => !!kept.set(key, value ?? "") },
    },
    onLocked,
  );

beforeEach(() => {
  send.mockReset();
  kept.clear();
});

describe("createPhotoTranslation", () => {
  it("asks about a new language once, and never about the learner's own", async () => {
    const photos = open();
    send.mockResolvedValue(photo("cs"));
    await photos.translate(jpeg);
    expect(languageQuestion(photos.get())).toEqual([]);

    send.mockResolvedValue(photo("tr"));
    await photos.translate(jpeg);
    expect(languageQuestion(photos.get())).toEqual(["tr"]);
    photos.confirm();
    expect(languageQuestion(photos.get())).toEqual([]);
    await photos.translate(jpeg);
    expect(languageQuestion(photos.get())).toEqual([]);
  });

  it("asks every time when the text could be in several languages", async () => {
    const photos = open();
    send.mockResolvedValue(photo("hr", ["sr", "sl"]));
    await photos.translate(jpeg);
    photos.confirm();
    await photos.translate(jpeg);
    expect(languageQuestion(photos.get())).toEqual(["hr", "sr", "sl"]);
  });

  it("reads the photo again as the language the learner named", async () => {
    const photos = open();
    send.mockResolvedValue(photo("sl"));
    await photos.translate(jpeg, "sl");
    expect(send).toHaveBeenCalledWith(jpeg, "sl");
    expect(photoLanguage(photos.get())).toBe("sl");
    expect(languageQuestion(photos.get())).toEqual([]);
  });

  it("drops a late answer about the photo before", async () => {
    const photos = open();
    let answer: (value: PhotoTranslation) => void = () => undefined;
    send.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const first = photos.translate(jpeg);
    send.mockResolvedValueOnce(photo("tr"));
    await photos.translate(jpeg);
    answer(photo("el"));
    await first;
    expect(photoLanguage(photos.get())).toBe("tr");
    expect(photos.get().busy).toBe(false);
  });

  it("tells a locked plan, a spent day and an unreadable photo apart", async () => {
    const onLocked = vi.fn();
    const photos = open(onLocked);
    send.mockRejectedValueOnce(new ApiError(403, { code: "feature_locked", feature: "photoTranslate" }));
    await photos.translate(jpeg);
    expect(onLocked).toHaveBeenCalledWith("photoTranslate");
    expect(photos.get().errorKey).toBeNull();

    send.mockRejectedValueOnce(new ApiError(429, { code: "limit", resetAt: "2026-12-26T00:00:00Z" }));
    await photos.translate(jpeg);
    expect(photos.get().limit).toEqual({ resetAt: "2026-12-26T00:00:00Z" });

    send.mockRejectedValueOnce(new ApiError(422, { code: "no_text" }));
    await photos.translate(jpeg);
    expect(photos.get().limit).toBeNull();
    expect(photos.get().errorKey).toBe("web.photo.nothing");
  });
});
