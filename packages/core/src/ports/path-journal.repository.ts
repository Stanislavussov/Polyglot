/** Something done on the Path that nothing else keeps, with what came of it. */
export type PathDeed =
  | { kind: "scene"; skill: string; said: string[]; better: { said: string; say: string }[] }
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
