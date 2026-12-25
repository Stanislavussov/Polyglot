import { classifyInput } from "./input-analyzer.js";

// Speech-to-text ends nearly everything with a full stop. On a single word or a short phrase
// that dot is noise: it lands in the dictionary as "Apple." Sentences keep their punctuation,
// and a question or exclamation mark always stays — it carries meaning.
const TRAILING_STOPS = /[.。…]+$/u;

// A pause to find a word makes the recogniser end the sentence there: "all people in the room. is evident". The next word
// in lower case says that it did not end. Short words before a stop are left: "etc. and", "т. е.".
const STOP_AT_A_PAUSE = /(?<=\p{L}{4})[.。…]+(?=\s+\p{Ll})/gu;

export function tidyTranscript(text: string): string {
  const trimmed = text.trim().replace(STOP_AT_A_PAUSE, "");
  const bare = trimmed.replace(TRAILING_STOPS, "").trimEnd();
  if (bare === "" || classifyInput(bare).type === "sentence") return trimmed;
  return bare;
}
