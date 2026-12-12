export function splitLastWord(text: string): { lead: string; tail: string } {
  const trimmed = text.trimEnd();
  const cut = trimmed.search(/\S+$/);
  return cut <= 0 ? { lead: "", tail: trimmed } : { lead: trimmed.slice(0, cut), tail: trimmed.slice(cut) };
}

/** `inline`: the last word and its button share a line; `wrap`: the button drops under the word. */
export type HeadlineLayout = "inline" | "wrap";

/** A headline never changes size to fit: shrinking translations one by one put 18px next to 20px. */
export function headlineLayout(available: number, needed: number): HeadlineLayout {
  return needed <= available || available <= 0 ? "inline" : "wrap";
}
