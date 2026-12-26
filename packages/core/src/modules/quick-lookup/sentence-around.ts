/** Longer than any useful sentence; the server cuts to its own limit. */
const MAX_CONTEXT = 300;
/** How far around the word to look: a block without paragraphs can hold a whole page. */
const REACH = 600;

/** The sentence that holds `text[start..end)`, cut around the word when it is too long to send. */
export function sentenceAround(text: string, start: number, end: number): string {
  const from = Math.max(0, start - REACH);
  // A line break in the page's code ends no sentence; the segmenter thinks it does.
  const near = text.slice(from, end + REACH).replace(/\s/g, " ");
  const wordStart = start - from;
  const wordEnd = end - from;
  let first = 0;
  let last = near.length;
  for (const { index, segment } of new Intl.Segmenter(undefined, { granularity: "sentence" }).segment(near)) {
    if (index <= wordStart) first = index;
    if (index + segment.length >= wordEnd) {
      last = index + segment.length;
      break;
    }
  }
  if (last - first > MAX_CONTEXT) {
    const spare = Math.max(0, MAX_CONTEXT - (wordEnd - wordStart));
    first = Math.max(first, wordStart - Math.floor(spare / 2));
    last = Math.min(last, first + MAX_CONTEXT);
  }
  return near.slice(first, last).replace(/\s+/g, " ").trim();
}
