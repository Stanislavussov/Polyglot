/** The learner's layout of the extension's card, as stored: core reads it through `arrangeLookupSections`. */
export interface StoredLookupSection {
  id: string;
  mode: string;
}

export interface LookupSectionsRepository {
  /** Null for a learner who never changed it. */
  get(userId: number): Promise<StoredLookupSection[] | null>;
  save(userId: number, sections: readonly StoredLookupSection[]): Promise<void>;
}
