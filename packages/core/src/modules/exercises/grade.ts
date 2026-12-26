import type { Exercise, Verdict } from "./types.js";

const APOSTROPHES = /[\u2018\u2019\u02bc`´]/g;
const PUNCTUATION = /[.,!?;:"“”„«»()…]/g;

const plain = (text: string): string =>
  text
    .normalize("NFC")
    .toLowerCase()
    .replace(APOSTROPHES, "'")
    .replace(PUNCTUATION, " ")
    .replace(/\s+[-–—]\s+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** `'d` is had or would, `'s` is, has or a possessive: each reading is tried. */
const SHORT_READINGS = ["had", "would"].flatMap((d) => [` is`, ` has`, `'s`].map((s) => ({ d: ` ${d}`, s })));

/** The full form and the short one are the same answer (05, section 4, rule 5). */
function englishReadings(text: string): string[] {
  const full = text
    .replace(/\bwon't\b/g, "will not")
    .replace(/\bcan't\b|\bcannot\b/g, "can not")
    .replace(/n't\b/g, " not")
    .replace(/'m\b/g, " am")
    .replace(/'re\b/g, " are")
    .replace(/'ve\b/g, " have")
    .replace(/'ll\b/g, " will");
  return SHORT_READINGS.map(({ d, s }) => full.replace(/'d\b/g, d).replace(/'s\b/g, s));
}

function readings(lang: string, text: string): string[] {
  const written = plain(text);
  return lang === "en" ? [...new Set(englishReadings(written))] : [written];
}

const withoutMarks = (text: string): string => text.normalize("NFD").replace(/\p{M}/gu, "");

function oneLetterOff(a: string, b: string): number | null {
  const [long, short] = a.length >= b.length ? [a, b] : [b, a];
  if (long.length - short.length > 1) return null;
  let at = 0;
  while (at < short.length && long[at] === short[at]) at++;
  const tail = long.length === short.length ? short.slice(at + 1) : short.slice(at);
  return long.slice(at + 1) === tail ? at : null;
}

/**
 * One slip of the finger in a long word is no miss, unless it stands in the ending, where the form being learned is:
 * "recieved" passes, "receive" for "received" does not.
 */
function isSlip(answer: string, expected: string): boolean {
  const given = answer.split(" ");
  const wanted = expected.split(" ");
  if (given.length !== wanted.length) return false;
  const off = wanted.flatMap((word, index) => (word === given[index] ? [] : [[word, given[index] ?? ""] as const]));
  const [pair] = off;
  if (!pair || off.length > 1) return false;
  const [word, typed] = pair;
  if (word.length < 6) return false;
  const at = oneLetterOff(typed, word);
  if (at !== null) return at < word.length - 3;
  // Two neighbours swapped.
  const first = [...word].findIndex((letter, index) => letter !== typed[index]);
  const swapped = word.slice(0, first) + (word[first + 1] ?? "") + (word[first] ?? "") + word.slice(first + 2);
  return typed === swapped && first < word.length - 4;
}

/** Case, spaces, punctuation and the kind of apostrophe never make an answer wrong. */
export function gradeText(lang: string, answer: string, accept: readonly string[]): Verdict {
  const given = readings(lang, answer);
  if (given.every((text) => text === "")) return "other";
  const wanted = accept.flatMap((text) => readings(lang, text));
  if (given.some((text) => wanted.includes(text))) return "right";
  const bare = given.map(withoutMarks);
  if (wanted.some((text) => bare.includes(withoutMarks(text)))) return "close";
  return given.some((text) => wanted.some((want) => isSlip(text, want))) ? "close" : "other";
}

const wordsOf = (text: string): string[] => plain(text).split(" ").filter(Boolean);

/** The gap filled together with words that stand beside it already: "I was crossing" for "I ___ the road". */
function withoutNeighbours(answer: string, prompt: string): string[] {
  const [before = "", after = ""] = prompt.split(/___|\[[^\]]+\]/);
  const given = answer.trim().split(/\s+/);
  const same = (words: string[], beside: string[]) => wordsOf(words.join(" ")).join(" ") === beside.join(" ");
  const led = given
    .map((_, count) => count)
    .filter((n) => n === 0 || same(given.slice(0, n), wordsOf(before).slice(-n)));
  return led.flatMap((start) => {
    const rest = given.slice(start);
    return rest.flatMap((_, n) =>
      n === 0 || same(rest.slice(rest.length - n), wordsOf(after).slice(0, n))
        ? [rest.slice(0, rest.length - n).join(" ")]
        : [],
    );
  });
}

/** An answer is one string: the option, the text, the tiles joined by spaces, or for `sort` a digit an item. */
export function grade(lang: string, exercise: Exercise, answer: string): Verdict {
  switch (exercise.kind) {
    case "choose":
      return answer === exercise.answer ? "right" : "other";
    case "sort":
      return answer === exercise.items.map(({ group }) => group).join("") ? "right" : "other";
    case "join":
      return gradeText(lang, answer, [
        ...exercise.accept,
        // The start stands on the page already: with it or without it is the same answer.
        ...(exercise.start ? exercise.accept.map((text) => withoutStart(text, exercise.start ?? "")) : []),
      ]);
    case "form":
    case "fix": {
      const verdicts = withoutNeighbours(answer, exercise.prompt).map((text) => gradeText(lang, text, exercise.accept));
      return (["right", "close"] as const).find((verdict) => verdicts.includes(verdict)) ?? "other";
    }
    default:
      return gradeText(lang, answer, exercise.accept);
  }
}

function withoutStart(text: string, start: string): string {
  return text.startsWith(start) ? text.slice(start.length) : text;
}
