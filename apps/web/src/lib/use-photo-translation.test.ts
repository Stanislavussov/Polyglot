/**
 * Spec — whose word on the language of a photo counts.
 *
 * 1. The AI finds the language. The learner is asked about it the first time a language that is not theirs comes up,
 *    and every time the text could be in several.
 * 2. "Yes" is remembered for that language; a named language is read again as that one, with nothing more to ask.
 * 3. An answer about an earlier photo is dropped. A locked plan opens the plans and is no error.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../platform/api";
import { settings } from "../vue/settings";
import { ApiError } from "./api-error";
import type { PhotoTranslation, Settings } from "./types";
import { usePhotoTranslation } from "./use-photo-translation";

const jpeg = new Blob();
const photo = (sourceLang: string, otherLangs: string[] = []): PhotoTranslation => ({
  sourceLang,
  otherLangs,
  blocks: [],
});
const send = vi.spyOn(api, "photoTranslate");
const store = new Map<string, string>();

beforeEach(() => {
  send.mockReset();
  store.clear();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
  });
  settings.value = { nativeLang: "ru", learningLangs: ["cs"], languages: [] } as unknown as Settings;
});

describe("usePhotoTranslation", () => {
  it("asks about a new language once, and never about the learner's own", async () => {
    const photos = usePhotoTranslation(vi.fn());
    send.mockResolvedValue(photo("cs"));
    await photos.translate(jpeg);
    expect(photos.question.value).toEqual([]);

    send.mockResolvedValue(photo("tr"));
    await photos.translate(jpeg);
    expect(photos.question.value).toEqual(["tr"]);
    photos.confirm();
    expect(photos.question.value).toEqual([]);
    await photos.translate(jpeg);
    expect(photos.question.value).toEqual([]);
  });

  it("asks every time when the text could be in several languages", async () => {
    const photos = usePhotoTranslation(vi.fn());
    send.mockResolvedValue(photo("hr", ["sr", "sl"]));
    await photos.translate(jpeg);
    photos.confirm();
    await photos.translate(jpeg);
    expect(photos.question.value).toEqual(["hr", "sr", "sl"]);
  });

  it("reads the photo again as the language the learner named", async () => {
    const photos = usePhotoTranslation(vi.fn());
    send.mockResolvedValue(photo("sl"));
    await photos.translate(jpeg, "sl");
    expect(send).toHaveBeenCalledWith(jpeg, "sl");
    expect(photos.language.value).toBe("sl");
    expect(photos.question.value).toEqual([]);
  });

  it("drops a late answer about the photo before", async () => {
    const photos = usePhotoTranslation(vi.fn());
    let answer: (value: PhotoTranslation) => void = () => undefined;
    send.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const first = photos.translate(jpeg);
    send.mockResolvedValueOnce(photo("tr"));
    await photos.translate(jpeg);
    answer(photo("el"));
    await first;
    expect(photos.language.value).toBe("tr");
    expect(photos.busy.value).toBe(false);
  });

  it("tells a locked plan, a spent day and an unreadable photo apart", async () => {
    const onLocked = vi.fn();
    const photos = usePhotoTranslation(onLocked);
    send.mockRejectedValueOnce(new ApiError(403, { code: "feature_locked", feature: "photoTranslate" }));
    await photos.translate(jpeg);
    expect(onLocked).toHaveBeenCalledWith("photoTranslate");
    expect(photos.errorKey.value).toBeNull();

    send.mockRejectedValueOnce(new ApiError(429, { code: "limit", resetAt: "2026-12-26T00:00:00Z" }));
    await photos.translate(jpeg);
    expect(photos.limit.value).toEqual({ resetAt: "2026-12-26T00:00:00Z" });

    send.mockRejectedValueOnce(new ApiError(422, { code: "no_text" }));
    await photos.translate(jpeg);
    expect(photos.limit.value).toBeNull();
    expect(photos.errorKey.value).toBe("web.photo.nothing");
  });
});
