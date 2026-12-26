/** A line of a scene as the learner saw it: the other person's with its translation, their own with what is better said. */
export interface SceneLineKept {
  role: "user" | "assistant";
  content: string;
  meaning?: string | undefined;
  better?: { said: string; say: string } | null | undefined;
  /** The aims this line got done, by number. */
  got?: number[] | undefined;
}

/** Something done on the Path that nothing else keeps, with what came of it. */
export type PathDeed =
  | {
      kind: "scene";
      skill: string;
      said: string[];
      better: { said: string; say: string }[];
      /** Missing in the scenes of 2026-12-26, the first day the journal was kept. */
      lines?: SceneLineKept[] | undefined;
    }
  /** A skill the learner ticked by hand. */
  | { kind: "step"; skill: string }
  | { kind: "week" | "month"; text: string };

export interface PathDeedKept {
  lang: string;
  at: Date;
  deed: PathDeed;
}

/** Only added to: what was done stays done. */
export interface PathJournalRepository {
  add(userId: number, lang: string, deed: PathDeed): Promise<void>;
  /** The oldest first. */
  between(userId: number, from: Date, to: Date): Promise<PathDeedKept[]>;
}
