/** Days on which a learner studied, kept for good: the momentum journal they come from is pruned after 90 days. */
export interface StudyDayRepository {
  /** `last`: the newest kept day, `YYYY-MM-DD`. */
  summary(userId: number): Promise<{ count: number; last: string | null }>;
  add(userId: number, days: readonly string[]): Promise<void>;
}
