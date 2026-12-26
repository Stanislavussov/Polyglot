import type { MemeAnswer } from "@polyglot/core/meme-talk";
import type { ExplainAnswer, ExplainGame, ExplainWordRef } from "@polyglot/core/word-explain";
import type { FeedSession } from "@polyglot/core/word-feed";
import type { SnakeSession } from "@polyglot/core/word-snake";
import { request } from "./api";
import type { AudioAccess, MentorTurn } from "./types";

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

export const learnApi = {
  mentorChat: (question: string, history: MentorTurn[]) =>
    request<{ question: string; answer: string }>("POST", "/mentor/chat", { question, history }),
  grammarCheck: (text: string) => request<GrammarResult>("POST", "/grammar-check", { text }),
  /** Without `lang`, in any language of the learner. */
  expression: (avoid: string[], lang?: string) =>
    request<{ expression: Expression }>("POST", "/expressions", { avoid, lang }),
  pickPresets: () => request<{ presets: PickPreset[]; noLanguage: boolean }>("GET", "/word-picker/presets"),
  pickSet: (about: PickSource, lang: string) => request<PickOutcome>("POST", "/word-picker/sets", { ...about, lang }),
  pickSave: (itemId: number) => request<SaveResult & { entryId: number }>("POST", `/word-picker/items/${itemId}/save`),
  pickSaveAll: (runId: number) =>
    request<SaveResult & { entries: { itemId: number; entryId: number }[] }>(
      "POST",
      `/word-picker/runs/${runId}/save-all`,
    ),
  snakeGame: (body: {
    seen: number[];
    seenStarters: string[];
    again?: number[];
    againStarters?: string[];
    language?: string;
    learnt?: boolean;
  }) => request<{ game: SnakeSession | null; audio: AudioAccess }>("POST", "/games/snake", body),
  snakeSaveStarter: (id: string, language: string) =>
    request<{ entryId: number }>("POST", "/games/snake/starters", { id, language }),
  savedGamePhrases: (game: PhraseGame, ids: readonly string[]) =>
    request<{ ids: string[] }>("POST", `/games/${game}/phrases/saved`, { ids }),
  saveGamePhrase: (game: PhraseGame, id: string) =>
    request<{ entryId: number }>("POST", `/games/${game}/phrases`, { id }),
  saveHeardWord: (id: string, word: string) => request<{ entryId: number }>("POST", "/games/radio/words", { id, word }),
  feedGame: (body: {
    seen: number[];
    seenStarters: string[];
    again: number[];
    againStarters: string[];
    language?: string;
    unlearnt?: boolean;
    learnt?: boolean;
    byEar?: boolean;
  }) => request<{ game: FeedSession | null; audio: AudioAccess }>("POST", "/games/feed", body),
  explainGame: (body: { seen: number[]; seenStarters: string[]; language?: string }) =>
    request<{ game: ExplainGame | null; audio: AudioAccess }>("POST", "/games/explain", body),
  explainWord: (body: { word: ExplainWordRef; language: string; description: string; helped: boolean }) =>
    request<ExplainAnswer>("POST", "/games/explain/descriptions", body),
  saveSuggestedWord: (text: string, language: string) =>
    request<{ entryId: number }>("POST", "/games/explain/words", { text, language }),
  describeMeme: (id: string, description: string) =>
    request<MemeAnswer>("POST", "/games/memes/descriptions", { id, description }),
  saveMemeWord: (text: string) => request<{ entryId: number }>("POST", "/games/memes/words", { text }),
  videos: (page: number) =>
    request<{
      videos: Video[];
      page: number;
      totalPages: number;
      suggestions: VideoSuggestion[];
      creators: VideoCreatorLang[];
    }>("GET", `/videos?page=${page}`),
  searchVideos: (lang: string, by: { creator: string } | { q: string }) =>
    request<{ videos: FoundVideo[] }>("GET", `/videos/search?${new URLSearchParams({ lang, ...by })}`),
  freshVideos: (lang: string) =>
    request<{ videos: FoundVideo[] }>("GET", `/videos/fresh?${new URLSearchParams({ lang })}`),
  creatorAbouts: (lang: string) =>
    request<{ abouts: Record<string, string> }>("GET", `/videos/creators?${new URLSearchParams({ lang })}`),
  likeVideo: (id: string, liked: boolean) => request<void>("PUT", "/videos/likes", { id, liked }, { keepalive: true }),
  recommendChannel: (lang: string, link: string) =>
    request<{ status: "added" | "known"; name: string }>("POST", "/videos/channels", { lang, link }),
  translateVideoTitle: (title: string) => request<{ translation: string }>("POST", "/videos/title", { title }),
  submitVideo: (body: { url: string } | { suggestion: { lang: string; index: number } }) =>
    request<VideoSubmit>("POST", "/videos", body),
  confirmVideo: (id: number) => request<{ status: "processing" }>("POST", `/videos/${id}/confirm`),
  cancelVideo: (id: number) => request<void>("POST", `/videos/${id}/cancel`),
  video: (id: number, page: number) =>
    request<{ video: Video; page: number; totalPages: number; totalPhrases: number; phrases: VideoPhrase[] }>(
      "GET",
      `/videos/${id}?page=${page}`,
    ),
  saveVideoPhrase: (phraseId: number) => request<SaveResult>("POST", `/videos/phrases/${phraseId}/save`),
  saveAllVideoPhrases: (id: number) => request<SaveResult>("POST", `/videos/${id}/save-all`),
  articles: (page: number) =>
    request<{ articles: Article[]; page: number; totalPages: number }>("GET", `/articles?page=${page}`),
  submitArticle: (url: string) => request<ArticleSubmit>("POST", "/articles", { url }),
  confirmArticle: (id: number) => request<{ status: "processing" }>("POST", `/articles/${id}/confirm`),
  cancelArticle: (id: number) => request<void>("POST", `/articles/${id}/cancel`),
  article: (id: number, page: number) =>
    request<{ article: Article; page: number; totalPages: number; phrases: ExtractedPhrase[] }>(
      "GET",
      `/articles/${id}?page=${page}`,
    ),
  saveArticlePhrase: (phraseId: number) => request<SaveResult>("POST", `/articles/phrases/${phraseId}/save`),
  saveAllArticlePhrases: (id: number) => request<SaveResult>("POST", `/articles/${id}/save-all`),
};
