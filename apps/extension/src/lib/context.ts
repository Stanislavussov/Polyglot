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

const BLOCKS = "p,li,td,th,dd,dt,h1,h2,h3,h4,h5,h6,blockquote,figcaption,caption,div,section,article,main,body";

/** The sentence around a selection on the page; none from a text the reader is writing. */
export function contextOf(selection: Selection): string | undefined {
  const range = selection.getRangeAt(0);
  const node = range.startContainer;
  const element = node instanceof Element ? node : node.parentElement;
  const block = element?.closest(BLOCKS);
  if (!block || (element instanceof HTMLElement && element.isContentEditable)) return undefined;
  const before = document.createRange();
  before.setStart(block, 0);
  before.setEnd(range.startContainer, range.startOffset);
  const start = before.toString().length;
  return sentenceAround(block.textContent ?? "", start, start + range.toString().length) || undefined;
}
