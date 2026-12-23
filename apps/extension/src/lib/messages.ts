export interface Lookup {
  text: string;
  sourceLang: string;
  translations: { lang: string; text: string; synonyms: string[] }[];
  savedEntryId: number | null;
  /** In the dictionary, or on its way there. */
  saved: boolean;
  canSave: boolean;
  /** Which words can be heard: a token per language. "off" shows no speaker at all. */
  audio: { access: "ok" | "locked" | "off"; tokens: Record<string, string> };
}

/** Every way a request can fail, as a message key the learner reads. */
export type Failure =
  | "disconnected"
  | "errEmpty"
  | "errSentence"
  | "errUnknown"
  | "errNoLanguages"
  | "errLimit"
  | "errSaveLimit"
  | "errCannotSave"
  | "errSpeechLocked"
  | "errSpeech"
  | "errGeneral";

export type Result<T> = { ok: true; value: T } | { ok: false; error: Failure };

/** What the card, the toolbar window and the connect page ask of the background script. */
export type Request =
  | { type: "lookup"; text: string; pageLang?: string }
  | { type: "save"; text: string; sourceLang: string }
  | { type: "speak"; token: string }
  | { type: "connect" }
  | { type: "redeem"; code: string }
  | { type: "status" }
  | { type: "unsaved" }
  | { type: "forget-unsaved" }
  | { type: "disconnect" };

/** Background → card: show yourself; `text` when the menu already knows the selection. */
export interface OpenCard {
  type: "open-card";
  text?: string;
}

export function ask<T>(request: Request): Promise<Result<T>> {
  return (
    chrome.runtime
      .sendMessage<Request, Result<T> | undefined>(request)
      .then((answer) => answer ?? { ok: false as const, error: "errGeneral" as const })
      // The browser stopped the background script mid-request, or the extension was updated.
      .catch(() => ({ ok: false as const, error: "errGeneral" as const }))
  );
}
