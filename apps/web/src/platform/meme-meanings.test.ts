/**
 * Spec — what a meme means, for whoever would rather not describe it:
 *
 * 1. Every meme is explained in every language of the site; whatever is written on the picture is translated too.
 * 2. In English the meme's own explanation is used, also when a language has no texts.
 */
import { getSupportedLangs } from "@polyglot/core";
import { MEMES } from "@polyglot/core/memes";
import { describe, expect, it } from "vitest";
import { meaningOf } from "../lib/meme-meanings";
import { gameBooks } from "./game-books";

const translated = getSupportedLangs().filter((lang) => lang !== "en");

describe("the meaning of a meme", () => {
  it.each(translated)("is there for every meme, with the words on the picture: %s", async (lang) => {
    const meanings = await gameBooks.memeMeanings(lang);
    expect(Object.keys(meanings)).toEqual(MEMES.map(({ id }) => id));
    for (const { id, shows, joke } of MEMES) {
      const meaning = meanings[id];
      expect(meaning?.joke.trim(), id).toBeTruthy();
      expect(meaning?.joke, id).not.toBe(joke);
      expect(Boolean(meaning?.says?.trim()), id).toBe(shows.includes('"'));
    }
  });

  it("is the meme's own explanation in English and where there are no texts", async () => {
    for (const meme of MEMES) {
      expect(meaningOf(meme, await gameBooks.memeMeanings("en"))).toEqual({ joke: meme.joke });
      expect(meaningOf(meme, await gameBooks.memeMeanings("xx"))).toEqual({ joke: meme.joke });
    }
  });
});
