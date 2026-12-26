import type { DeviceStorage } from "./ports";

const KEY = "polyglot-recent-reactions";
const USUAL = ["👍", "😂", "🤯", "😮", "❤️"];

export interface RecentReactions {
  /** The last used first; the usual ones fill the places that are left. */
  quick: () => string[];
  remember: (emoji: string) => void;
}

export function createRecentReactions({ storage }: { storage: DeviceStorage }): RecentReactions {
  function recent(): string[] {
    try {
      const saved: unknown = JSON.parse(storage.get(KEY) ?? "[]");
      return Array.isArray(saved) ? saved.filter((emoji) => typeof emoji === "string") : [];
    } catch {
      return [];
    }
  }
  const first = (emoji: readonly string[]) => [...new Set([...emoji, ...recent(), ...USUAL])].slice(0, USUAL.length);
  return {
    quick: () => first([]),
    remember: (emoji) => void storage.set(KEY, JSON.stringify(first([emoji]))),
  };
}
