/** A few sentences. A longer text is a story, and its review would be too long to read. */
export const MAX_MEME_DESCRIPTION_LENGTH = 500;

/** A real picture from the internet that its author lets everybody use. */
export interface Meme {
  id: string;
  width: number;
  height: number;
  /** What is seen, with the caption word for word. The judge compares with it, and a learner who does not see the picture hears it. */
  shows: string;
  /** Why people laugh. The judge reads it, and so does a learner who asks what the meme means (translated in `apps/web/src/memes`). */
  joke: string;
  /** Most of these licences are kept only while the author and the licence stand by the picture. */
  author: string;
  license: string;
  licenseUrl?: string;
  source: string;
  /** One that everybody on the internet has met: these come first (owner, 2026-12-26). */
  famous?: true;
}

/** A place where the learner's words were wrong or not what one says. */
export interface MemeFix {
  /** Copied from the description. */
  said: string;
  better: string;
  /** In the interface language. */
  why: string;
}

export interface MemeWord {
  text: string;
  meaning: string;
}

export type MemeAnswer =
  | {
      /** "off_picture": it is English, but about something else. */
      status: "described" | "off_picture";
      /** What was told well and what was left out, in the interface language. Never a mark or a number. */
      comment: string;
      fixes: MemeFix[];
      /** The same thought as a native speaker would put it. */
      natural: string;
      /** From `natural`, worth keeping. */
      words: MemeWord[];
    }
  | { status: "other_language" };
