/**
 * Goal-ladder persistence over the momentum journal.
 * Imported by path, not through `ports/index.ts` (CLAUDE.md rule 4).
 */
import type { ActivityEvent } from "../modules/momentum/progress-goals.js";

export interface ProgressRepository {
  listActivityEvents(userId: number, from: Date, to: Date): Promise<ActivityEvent[]>;
  /** Claims `milestone:<n>` tokens; returns every milestone this user has ever claimed. */
  claimMilestones(userId: number, milestones: ReadonlyArray<number>, at: Date): Promise<number[]>;
}
