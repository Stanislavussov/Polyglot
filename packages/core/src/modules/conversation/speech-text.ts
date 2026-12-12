/** Splits a reply into sentences so the first one can be voiced while the rest are synthesised. */
export function splitSentences(text: string): string[] {
  const parts = text
    .replace(/\s+/gu, " ")
    .trim()
    .match(/[^.!?…]+(?:[.!?…]+["»”)]*|$)/gu);
  if (!parts) return [];
  const sentences: string[] = [];
  for (const raw of parts) {
    const part = raw.trim();
    if (part === "") continue;
    // "Oh!" alone makes a clip too short to be worth a request; it rides with the next sentence.
    const previous = sentences.at(-1);
    if (previous !== undefined && previous.length < 12) sentences[sentences.length - 1] = `${previous} ${part}`;
    else sentences.push(part);
  }
  return sentences;
}

export function stripStressMarks(text: string): string {
  return text.replaceAll("\u0301", "");
}

// About 15 spoken characters a second at a tutor's calm pace; close enough to meter a monthly pool.
const SPOKEN_CHARS_PER_SEC = 15;

export function estimateSpeechSec(text: string): number {
  return Math.ceil(stripStressMarks(text).length / SPOKEN_CHARS_PER_SEC);
}

/** Seconds of audio in a 16-bit PCM WAV, or null when the bytes are not one. */
export function wavDurationSec(bytes: Uint8Array): number | null {
  const header = 44;
  if (bytes.length < header) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (offset: number) => String.fromCharCode(...bytes.subarray(offset, offset + 4));
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") return null;
  const byteRate = view.getUint32(28, true);
  if (byteRate === 0) return null;
  return (bytes.length - header) / byteRate;
}

// Scribe tags what it hears besides words ("[muffled speech]", "(laughs)"); a learner never says
// brackets, and a tag left in the line was checked for mistakes like the learner's own words.
const AUDIO_EVENT = /[[(][^\])]{1,40}[\])]/gu;

export function stripAudioEvents(text: string): string {
  return text.replace(AUDIO_EVENT, " ").replace(/\s+/gu, " ").trim();
}
