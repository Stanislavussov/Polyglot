import type { MemeAnswer } from "@polyglot/core/meme-talk";
import type { ExplainAnswer, ExplainGame, ExplainWordRef } from "@polyglot/core/word-explain";
import type { FeedSession } from "@polyglot/core/word-feed";
import type { SnakeSession } from "@polyglot/core/word-snake";
import type {
  Article,
  ArticleSubmit,
  Expression,
  ExtractedPhrase,
  FoundVideo,
  GrammarResult,
  PhraseGame,
  PickOutcome,
  PickPreset,
  PickSource,
  SaveResult,
  Video,
  VideoCreatorLang,
  VideoPhrase,
  VideoSubmit,
  VideoSuggestion,
} from "../lib/learn-types";
import type { RulesHome, RuleTopic, StudyLesson, TopicReturn } from "../lib/rules-types";
import type { AudioAccess, MentorTurn } from "../lib/types";
import { zoneQuery } from "./api";
import type { Server } from "./ports";

const zoned = (params: Record<string, string>): string => {
  const zone = zoneQuery();
  return `${zone || "?"}${zone && "&"}${new URLSearchParams(params)}`;
};

/** The requests of the learning pages and the games. */
export function createLearnApi(server: Server) {
  return {
    mentorChat: (question: string, history: MentorTurn[]) =>
      server.request<{ question: string; answer: string }>("POST", "/mentor/chat", { question, history }),
    grammarCheck: (text: string) => server.request<GrammarResult>("POST", "/grammar-check", { text }),
    expression: (avoid: string[]) => server.request<{ expression: Expression }>("POST", "/expressions", { avoid }),
    pickPresets: () => server.request<{ presets: PickPreset[]; noLanguage: boolean }>("GET", "/word-picker/presets"),
    pickSet: (about: PickSource, lang: string) =>
      server.request<PickOutcome>("POST", "/word-picker/sets", { ...about, lang }),
    pickSave: (itemId: number) =>
      server.request<SaveResult & { entryId: number }>("POST", `/word-picker/items/${itemId}/save`),
    pickSaveAll: (runId: number) =>
      server.request<SaveResult & { entries: { itemId: number; entryId: number }[] }>(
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
    }) => server.request<{ game: SnakeSession | null; audio: AudioAccess }>("POST", "/games/snake", body),
    snakeSaveStarter: (id: string, language: string) =>
      server.request<{ entryId: number }>("POST", "/games/snake/starters", { id, language }),
    savedGamePhrases: (game: PhraseGame, ids: readonly string[]) =>
      server.request<{ ids: string[] }>("POST", `/games/${game}/phrases/saved`, { ids }),
    saveGamePhrase: (game: PhraseGame, id: string) =>
      server.request<{ entryId: number }>("POST", `/games/${game}/phrases`, { id }),
    saveHeardWord: (id: string, word: string) =>
      server.request<{ entryId: number }>("POST", "/games/radio/words", { id, word }),
    feedGame: (body: {
      seen: number[];
      seenStarters: string[];
      again: number[];
      againStarters: string[];
      language?: string;
      unlearnt?: boolean;
      learnt?: boolean;
      byEar?: boolean;
    }) => server.request<{ game: FeedSession | null; audio: AudioAccess }>("POST", "/games/feed", body),
    explainGame: (body: { seen: number[]; seenStarters: string[]; language?: string }) =>
      server.request<{ game: ExplainGame | null; audio: AudioAccess }>("POST", "/games/explain", body),
    explainWord: (body: { word: ExplainWordRef; language: string; description: string; helped: boolean }) =>
      server.request<ExplainAnswer>("POST", "/games/explain/descriptions", body),
    saveSuggestedWord: (text: string, language: string) =>
      server.request<{ entryId: number }>("POST", "/games/explain/words", { text, language }),
    describeMeme: (id: string, description: string) =>
      server.request<MemeAnswer>("POST", "/games/memes/descriptions", { id, description }),
    saveMemeWord: (text: string) => server.request<{ entryId: number }>("POST", "/games/memes/words", { text }),
    videos: (page: number) =>
      server.request<{
        videos: Video[];
        page: number;
        totalPages: number;
        suggestions: VideoSuggestion[];
        creators: VideoCreatorLang[];
      }>("GET", `/videos?page=${page}`),
    searchVideos: (lang: string, by: { creator: string } | { q: string }) =>
      server.request<{ videos: FoundVideo[] }>("GET", `/videos/search?${new URLSearchParams({ lang, ...by })}`),
    freshVideos: (lang: string) =>
      server.request<{ videos: FoundVideo[] }>("GET", `/videos/fresh?${new URLSearchParams({ lang })}`),
    creatorAbouts: (lang: string) =>
      server.request<{ abouts: Record<string, string> }>("GET", `/videos/creators?${new URLSearchParams({ lang })}`),
    likeVideo: (id: string, liked: boolean) =>
      server.request<void>("PUT", "/videos/likes", { id, liked }, { keepalive: true }),
    recommendChannel: (lang: string, link: string) =>
      server.request<{ status: "added" | "known"; name: string }>("POST", "/videos/channels", { lang, link }),
    translateVideoTitle: (title: string) => server.request<{ translation: string }>("POST", "/videos/title", { title }),
    submitVideo: (body: { url: string } | { suggestion: { lang: string; index: number } }) =>
      server.request<VideoSubmit>("POST", "/videos", body),
    confirmVideo: (id: number) => server.request<{ status: "processing" }>("POST", `/videos/${id}/confirm`),
    cancelVideo: (id: number) => server.request<void>("POST", `/videos/${id}/cancel`),
    video: (id: number, page: number) =>
      server.request<{ video: Video; page: number; totalPages: number; totalPhrases: number; phrases: VideoPhrase[] }>(
        "GET",
        `/videos/${id}?page=${page}`,
      ),
    saveVideoPhrase: (phraseId: number) => server.request<SaveResult>("POST", `/videos/phrases/${phraseId}/save`),
    saveAllVideoPhrases: (id: number) => server.request<SaveResult>("POST", `/videos/${id}/save-all`),
    articles: (page: number) =>
      server.request<{ articles: Article[]; page: number; totalPages: number }>("GET", `/articles?page=${page}`),
    submitArticle: (url: string) => server.request<ArticleSubmit>("POST", "/articles", { url }),
    confirmArticle: (id: number) => server.request<{ status: "processing" }>("POST", `/articles/${id}/confirm`),
    cancelArticle: (id: number) => server.request<void>("POST", `/articles/${id}/cancel`),
    article: (id: number, page: number) =>
      server.request<{ article: Article; page: number; totalPages: number; phrases: ExtractedPhrase[] }>(
        "GET",
        `/articles/${id}?page=${page}`,
      ),
    saveArticlePhrase: (phraseId: number) => server.request<SaveResult>("POST", `/articles/phrases/${phraseId}/save`),
    saveAllArticlePhrases: (id: number) => server.request<SaveResult>("POST", `/articles/${id}/save-all`),
    // The answers go through the outbox: `study-run.ts`.
    rules: (lang?: string) => server.request<RulesHome>("GET", `/rules${lang ? zoned({ lang }) : zoneQuery()}`),
    ruleTopic: (id: string) => server.request<RuleTopic>("GET", `/rules/topic${zoned({ id })}`),
    ruleLesson: (id: string) => server.request<StudyLesson>("GET", `/rules/lesson${zoned({ id })}`),
    ruleReturn: (id: string) => server.request<TopicReturn>("GET", `/rules/return${zoned({ id })}`),
  };
}

export type LearnApi = ReturnType<typeof createLearnApi>;
