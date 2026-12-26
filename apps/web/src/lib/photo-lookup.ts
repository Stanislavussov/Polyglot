import { api } from "../platform/api";

type Found = Awaited<ReturnType<typeof api.photoLookup>>;

const asked = new Map<string, Promise<Found>>();

/** The quick translation of printed words, asked once: the screen and a save that came before the answer share it. */
export function lookUp(text: string, lang: string): Promise<Found> {
  const key = `${lang} ${text}`;
  const before = asked.get(key);
  if (before) return before;
  const answer = api.photoLookup(text, lang);
  asked.set(key, answer);
  // A failed one may be asked again.
  answer.catch(() => asked.delete(key));
  return answer;
}
