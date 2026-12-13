/** The tutor's voice and tone a learner picked for their talks; the choice sticks per device. */

const VOICE_KEY = "talk.voice";
const TONE_KEY = "talk.tone";

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage off: the choice lasts this visit.
  }
}

/** The remembered pick while it is still offered; otherwise the fallback. */
export function pickOffered<T extends string | null>(
  stored: string | null,
  offered: readonly string[],
  fallback: T,
): string | T {
  return stored !== null && offered.includes(stored) ? stored : fallback;
}

/** The remembered tone when the learner wrote it themselves; empty when it is one of ours or unset. */
export function ownTone(stored: string | null, offered: readonly string[]): string {
  return stored !== null && !offered.includes(stored) ? stored : "";
}

export const storedVoice = () => read(VOICE_KEY);
export const storedTone = () => read(TONE_KEY);
export const rememberVoice = (voice: string) => write(VOICE_KEY, voice);
export const rememberTone = (tone: string | null) => write(TONE_KEY, tone);

/** Voices are stored as the provider names them ("sarah"); a learner reads a name. */
export function voiceName(voice: string): string {
  return voice.charAt(0).toLocaleUpperCase() + voice.slice(1);
}
