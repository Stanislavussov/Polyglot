/**
 * Spec — words that a listener cannot tell apart:
 *
 * 1. Homophones of every language with many of them count as one sound, with or without an article.
 * 2. Words that only look a little alike do not. Being too strict costs nothing but another trap.
 */
import { describe, expect, it } from "vitest";
import { soundKey } from "./sounds.js";

describe("soundKey", () => {
  it.each([
    ["en", "sea", "to see"],
    ["en", "the flour", "flower"],
    ["en", "write", "right"],
    ["en", "knight", "night"],
    ["en", "one", "won"],
    ["en", "piece", "peace"],
    ["en", "whole", "hole"],
    ["de", "das Meer", "mehr"],
    ["de", "die Wahl", "der Wal"],
    ["de", "das Rad", "der Rat"],
    ["de", "viel", "fiel"],
    ["cs", "být", "bít"],
    ["pl", "morze", "może"],
    ["pl", "Bóg", "buk"],
    ["pl", "hart", "chart"],
    ["fr", "le maire", "la mer"],
    ["fr", "vert", "verre"],
    ["fr", "cent", "sans"],
    ["fr", "l'eau", "haut"],
    ["es", "tuvo", "tubo"],
    ["es", "casa", "caza"],
    ["es", "valla", "vaya"],
    ["it", "l'anno", "hanno"],
    ["ru", "код", "кот"],
    ["ru", "гриб", "грипп"],
    ["ru", "компания", "кампания"],
  ])("%s: hears %s and %s as one", (lang, a, b) => {
    expect(soundKey(b, lang)).toBe(soundKey(a, lang));
  });

  it.each([
    ["de", "der Hund", "die Katze"],
    ["en", "the dog", "the cat"],
    ["ru", "стол", "дом"],
    ["fr", "le chien", "le chat"],
    ["cs", "pes", "kočka"],
  ])("%s: tells %s from %s", (lang, a, b) => {
    expect(soundKey(b, lang)).not.toBe(soundKey(a, lang));
  });
});
