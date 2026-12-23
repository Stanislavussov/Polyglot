import type { EncyclopediaArticle } from "./quick-detail.repository.js";

export interface EncyclopediaPort {
  /**
   * The article called `title` in the `titleLang` edition, told in `readerLang` where that edition
   * has it too. Null for no article, a list of meanings, or a source that does not answer.
   */
  find(title: string, titleLang: string, readerLang: string): Promise<EncyclopediaArticle | null>;
}
