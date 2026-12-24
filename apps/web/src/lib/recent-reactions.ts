const KEY = "polyglot-recent-reactions";
const USUAL = ["👍", "😂", "🤯", "😮", "❤️"];

/** The last used first; the usual ones fill the places that are left. */
export function quickReactions(recent: string[]): string[] {
  return [...new Set([...recent, ...USUAL])].slice(0, USUAL.length);
}

export function recentReactions(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(saved) ? saved.filter((emoji) => typeof emoji === "string") : [];
  } catch {
    return [];
  }
}

export function rememberReaction(emoji: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(quickReactions([emoji, ...recentReactions()])));
  } catch {
    // Storage can be closed (private mode): the usual row still works.
  }
}
