import type { AudioAccess } from "./types";

// What the learning pages get from the server and send to it.

/** The games with phrases of their own. */
export type PhraseGame = "run" | "slope" | "lock" | "radio";

export interface GrammarIssue {
  fragment: string;
  correction: string;
  category: string;
  categoryLabel: string;
  explanation: string;
  example: string;
}

export type GrammarResult =
  | {
      status: "checked";
      language: string;
      correctedText: string;
      naturalAlternative: string | null;
      errors: GrammarIssue[];
    }
  | { status: "unsupported_language"; languages: string[] };

export interface Expression {
  expression: string;
  translation?: string | null;
  meaning: string;
  sourceKind: string;
  sourceTitle?: string | null;
  example: string;
  lang: string;
  /** Null for an expression in the learner's own language: that one is not spoken. */
  audio: { access: AudioAccess; token: string } | null;
}

export interface LangOption {
  code: string;
  flag: string | null;
  name: string;
}

export interface PickPreset {
  id: number;
  slug: string;
  title: string;
  langs: LangOption[];
}

/** A topic from the list, or one of the learner's own. */
export type PickSource = { presetId: number } | { topic: string } | { skill: string };

export interface PickItem {
  id: number;
  word: string;
  nativeTranslation: string;
  emoji: string | null;
  type: string | null;
  level: string | null;
  exampleTarget: string | null;
  exampleNative: string | null;
  note: string | null;
  saved: boolean;
  /** The dictionary entry it was saved as: what Remove and Restore act on. */
  entryId: number | null;
}

export interface PickedSet {
  audio: AudioAccess;
  run: { id: number; presetId: number | null; title: string; lang: LangOption };
  items: PickItem[];
}

export type PickOutcome = ({ status: "generated" } & PickedSet) | { status: "empty"; others: PickPreset[] };

export interface Video {
  id: number;
  videoId: string;
  title: string | null;
  channel: string | null;
  url: string;
  durationSeconds: number | null;
  language: string;
  status: "pending" | "processing" | "completed" | "failed";
  createdAt: string;
}

export interface VideoSuggestion extends Taste {
  lang: string;
  index: number;
  title: string;
  channel: string;
  url: string;
  videoId: string | null;
  flag: string | null;
}

export type VideoCreatorGroupId = "life" | "talk" | "knowledge" | "leisure" | "languages" | "streamers" | "recommended";

export interface Taste {
  /** By this learner. */
  liked: boolean;
  /** By any learner: it gets a star and stands first. */
  recommended: boolean;
}

export interface VideoCreator extends Taste {
  id: string;
  /** YouTube's own id: what a like is given to. */
  channelId: string;
  name: string;
  avatarUrl: string | null;
  /** One line in the interface language; null until it is written, empty when there is nothing to say. */
  about: string | null;
}

export interface VideoCreatorLang {
  lang: string;
  groups: { group: VideoCreatorGroupId; creators: VideoCreator[] }[];
  /** Null: nobody asked for them today yet, `freshVideos` has them chosen. */
  fresh: FoundVideo[] | null;
}

export interface FoundVideo extends Taste {
  videoId: string;
  title: string;
  channel: string;
  durationSeconds: number | null;
  views: number | null;
  channelAvatarUrl: string | null;
  url: string;
}

/** A phrase found in a video or an article. */
export interface ExtractedPhrase {
  id: number;
  phrase: string;
  nativeTranslation: string | null;
  emoji: string | null;
  type: string | null;
  level: string | null;
  context: string | null;
  saved: boolean;
}

export interface VideoPhrase extends ExtractedPhrase {
  timestampSeconds: number | null;
}

export type VideoSubmit =
  | { status: "existing"; video: Video }
  | { status: "confirm"; video: Video; remaining: number | null; limit: number | null };

export interface Article {
  id: number;
  title: string;
  url: string;
  siteName: string | null;
  language: string;
  wordCount: number;
  truncated: boolean;
  status: "pending" | "processing" | "completed" | "failed";
  createdAt: string;
}

export type ArticleSubmit =
  | { status: "existing"; article: Article }
  | { status: "confirm"; article: Article; excerpt: string };

export interface SaveResult {
  saved: number;
  alreadySaved: boolean;
}

/** A phrase met in a game that brings its own. */
export interface PlayedPhrase {
  id: string;
  /** Absent for English, the one language most games with phrases of their own have. */
  lang?: string;
  text: string;
  meaning?: { lang: string; text: string };
  example?: string;
  /** False without a meaning in the learner's own language: there is nothing to put on the card. */
  savable: boolean;
}
