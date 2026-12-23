/** An encyclopedia article as a short excerpt; `summary` is null when there is none in the reader's language. */
export interface EncyclopediaArticle {
  title: string;
  summary: string | null;
  url: string;
}

/** What one section of the extension's card says about a word. */
export interface QuickDetail {
  lines: string[];
  article: EncyclopediaArticle | null;
}

export interface QuickDetailKey {
  text: string;
  sourceLang: string;
  section: string;
  /** The language the answer is written in. */
  lang: string;
  /** Hash of the sentence around the word; "" for the word alone. */
  contextKey: string;
}

/** Answers shared by every reader who meets the same word. Holds no reader id and no sentence. */
export interface QuickDetailRepository {
  find(key: QuickDetailKey): Promise<QuickDetail | null>;
  /** Keeps the first answer when two readers ask at the same moment; never throws on a duplicate. */
  save(key: QuickDetailKey, detail: QuickDetail): Promise<void>;
}
