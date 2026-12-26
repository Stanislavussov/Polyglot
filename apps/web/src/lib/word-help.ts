/** The rules of help with a word (`WordHelp`): which text it is offered for and where a word begins and ends. */

export interface Span {
  start: number;
  end: number;
}

/** As the server's own limit: a longer selection is there to be copied. */
const LONGEST = 60;

/** What to put on a text the learner came to read: there one tap on a word is enough, and the arrow keys walk through the words. */
export const READABLE = { "data-word-help": "", tabindex: 0 } as const;

export function wordsIn(text: string, lang: string): Span[] {
  return [...new Intl.Segmenter(lang, { granularity: "word" }).segment(text)]
    .filter(({ isWordLike }) => isWordLike)
    .map(({ index, segment }) => ({ start: index, end: index + segment.length }));
}

/** The word under a tap; a tap on the space after it still means it. */
export function wordAt(text: string, offset: number, lang: string): Span | null {
  return wordsIn(text, lang).find(({ start, end }) => start <= offset && offset <= end) ?? null;
}

/** The word an arrow key leads to; at the ends it stays. */
export function wordBeside(text: string, lang: string, from: Span | null, step: 1 | -1): Span | null {
  const words = wordsIn(text, lang);
  if (!from) return words[0] ?? null;
  const beside =
    step === 1 ? words.find(({ start }) => start >= from.end) : words.findLast(({ end }) => end <= from.start);
  return beside ?? from;
}

export const isShortEnough = (text: string): boolean => text.length <= LONGEST && /\p{L}/u.test(text);

/** What the learner reads daily needs no help: only text marked as another language, or written in another script. */
export function isForeign(text: string, marked: string | null, native: string, page: string): boolean {
  const main = (code: string) => code.toLowerCase().split("-")[0];
  if (marked) return main(marked) !== main(native);
  return CYRILLIC.has(main(page) ?? "") && /\p{Script=Latin}/u.test(text) && !/\p{Script=Cyrillic}/u.test(text);
}
const CYRILLIC = new Set(["ru", "uk", "kk"]);
