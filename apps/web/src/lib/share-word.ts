import { shallowRef } from "vue";
import type { ShareableWord } from "./types";

/** The word waiting for a friend to be chosen; the shell's one sheet shows it, whatever page the word is on. */
export const wordToShare = shallowRef<{ text: string; word: ShareableWord } | null>(null);

export function shareWord(text: string, word: ShareableWord): void {
  wordToShare.value = { text, word };
}
