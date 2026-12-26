import { readdirSync } from "node:fs";
import { expect, it } from "vitest";
import { EMOJI_GROUPS } from "../lib/emoji-set";
import { texts } from "./texts";

it("names every emoji in every interface language", async () => {
  const all = EMOJI_GROUPS.flatMap((group) => group.emoji);
  const locales = readdirSync("packages/core/src/modules/i18n/locales").map((file) => file.replace(".json", ""));
  for (const lang of locales) {
    expect(Object.keys((await texts.emojiWords(lang)) ?? {}), lang).toEqual(all);
  }
});
