import { sentenceAround } from "@polyglot/core/sentence-around";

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
