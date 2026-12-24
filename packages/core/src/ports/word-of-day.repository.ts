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

/** One prepared word as it is written in one language. */
export interface DailyWordText {
  id: number;
  position: number;
  text: string;
}

export interface ShownDailyWord {
  dailyWordId: number;
  lang: string;
  /** The level the learner was aiming for when the word was chosen. */
  goalLevel: string;
}

/** The ready-made words of the day, the same for all learners, and which of them each learner was shown. */
export interface WordOfDayRepository {
  /** The level's words in one language; none when the language has no prepared words. */
  listTexts(level: string, lang: string): Promise<DailyWordText[]>;
  /** What the learner was shown on a local day ("YYYY-MM-DD"). */
  findShown(userId: number, day: string): Promise<ShownDailyWord | null>;
  /** The last day before `day` on which each word was shown in this language. */
  listLastShown(userId: number, lang: string, day: string): Promise<{ dailyWordId: number; day: string }[]>;
  /** One word a day: a second one for the same day replaces the first. */
  markShown(userId: number, day: string, shown: ShownDailyWord): Promise<void>;
  /** Every text of this language the learner saved (removed ones too), got as a translation or asked to translate. */
  listMetTexts(userId: number, lang: string): Promise<string[]>;
  findById(id: number): Promise<DailyWord | null>;
  /** Adds missing words and corrects changed ones; returns how many rows it wrote. */
  putAll(rows: readonly DailyWordRow[]): Promise<number>;
}
