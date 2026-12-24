import type { FeatureState } from "@polyglot/core/paid-features";

/** One part of the card, in the learner's order; one they hid does not come. */
export interface CardSection {
  id: string;
  mode: "auto" | "tap";
  /** The paid feature the plan lacks; an older server does not say, and then a press finds out. */
  locked?: string;
}

export interface Lookup {
  text: string;
  sourceLang: string;
  translations: { lang: string; text: string; synonyms: string[] }[];
  savedEntryId: number | null;
  /** In the dictionary, or on its way there. */
  saved: boolean;
  canSave: boolean;
  sections: CardSection[];
  /** Which words can be heard: a token per language. "off" shows no speaker at all. */
  audio: { access: FeatureState; tokens: Record<string, string> };
}

/** What one section says: our own lines, an encyclopedia article, or both. */
export interface Detail {
  /** The language it is written in. */
  lang: string;
  lines: string[];
  article: { title: string; summary: string | null; url: string } | null;
}

/** The word where it stands: its sentence tells which of its meanings is meant. */
export interface Selected {
  text: string;
  pageLang?: string;
  context?: string;
}

/** Asked from a private window, which must leave no trace in the history. */
interface Unrecorded {
  unrecorded?: true;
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
  | "errSpeech"
  | "errLocked"
  | "errNoDetail"
  | "errGeneral";

export type Result<T> = { ok: true; value: T } | { ok: false; error: Failure };

/** What the card, the toolbar window and the connect page ask of the background script. */
export type Request =
  | ({ type: "lookup" } & Selected & Unrecorded)
  | { type: "detail"; section: string; text: string; sourceLang: string; context?: string }
  | { type: "save"; text: string; sourceLang: string; context?: string }
  | { type: "speak"; token: string }
  | { type: "connect" }
  | { type: "redeem"; code: string }
  | { type: "status" }
  | { type: "unsaved" }
  | { type: "forget-unsaved" }
  | { type: "history" }
  | { type: "forget-history"; at?: number }
  | { type: "keep-in-account"; on: boolean }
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
