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

/** Voices are stored as the provider names them ("sarah"); a learner reads a name. */
export function voiceName(voice: string): string {
  return voice.charAt(0).toLocaleUpperCase() + voice.slice(1);
}
