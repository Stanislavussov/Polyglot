import { splitSentences } from "./speech-text.js";

export interface SentenceFeed {
  /** Sentences that became complete in the reply as written so far. */
  take(soFar: string): string[];
  /** The rest, once the reply is finished. */
  finish(full: string): string[];
  /** True when the text was swapped for another after a sentence had gone out. */
  replaced(): boolean;
}

// A sentence is complete only once text follows its closing mark: "3." or "Dr." alone could be
// the start of "3.5" or "Dr. Smith", and splitSentences decides on the text it is given.
const SENTENCE_END = /[.!?…]+["»”)]*\s+(?=\S)/gu;

/**
 * Cuts a reply into sentences while it is still being written, so the first one can be voiced
 * early. The sentences are the same splitSentences gives for the finished reply.
 */
export function createSentenceFeed(): SentenceFeed {
  let consumed = "";
  let sent = 0;
  let stopped = false;

  const ready = (text: string, final: boolean): string[] => {
    if (stopped) return [];
    if (!text.startsWith(consumed)) {
      // A fallback model began its own reply. Nothing voiced yet: follow it. Otherwise the
      // learner has already heard the first reply's opening, and a second one must not follow.
      if (sent > 0) {
        stopped = true;
        return [];
      }
      consumed = "";
    }
    const rest = text.slice(consumed.length);
    let cut = final ? rest.length : 0;
    if (!final) for (const match of rest.matchAll(SENTENCE_END)) cut = match.index + match[0].length;
    const sentences = splitSentences(rest.slice(0, cut));
    // "Oh!" rides with the sentence after it, which has not arrived yet.
    const last = sentences.at(-1);
    if (!final && last !== undefined && last.length < 12) {
      sentences.pop();
      cut = rest.slice(0, cut).lastIndexOf(last);
      // Odd spacing inside the held-back piece: wait for more text rather than guess where it starts.
      if (cut < 0) return [];
    }
    consumed += rest.slice(0, cut);
    sent += sentences.length;
    return sentences;
  };

  return {
    take: (soFar) => ready(soFar, false),
    finish: (full) => ready(full, true),
    replaced: () => stopped,
  };
}
