export interface DailyWordRow {
  /** CEFR level: "A1" … "C2". */
  level: string;
  /** The word's turn within its level, from 0. */
  position: number;
  /** The same word in every language that has one: language code → text. */
  texts: Record<string, string>;
  /** Language code → what the word means, explained in that language. */
  meanings: Record<string, string>;
  /** Language code → one sentence with the word, the same in every language. */
  examples: Record<string, string>;
}

export interface DailyWord extends DailyWordRow {
  id: number;
}

/** The ready-made words of the day, the same for all learners. */
export interface WordOfDayRepository {
  findByTurn(level: string, position: number): Promise<DailyWord | null>;
  findById(id: number): Promise<DailyWord | null>;
  /** Adds missing words and corrects changed ones; returns how many rows it wrote. */
  putAll(rows: readonly DailyWordRow[]): Promise<number>;
}
