import { api } from "./api";

type Found = Awaited<ReturnType<typeof api.photoLookup>>;

const asked = new Map<string, Promise<Found>>();

/** The quick translation of a word, asked once: the screen and a save that came before the answer share it. */
export function lookUp(text: string, lang: string, context?: string): Promise<Found> {
  const key = JSON.stringify([lang, text, context]);
  const before = asked.get(key);
  if (before) return before;
  const answer = api.photoLookup(text, lang, context);
  asked.set(key, answer);
  // A failed one may be asked again.
  answer.catch(() => asked.delete(key));
  return answer;
}
