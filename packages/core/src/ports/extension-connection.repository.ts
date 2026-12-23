/** A browser whose extension may translate and save for this learner. Removing the row cuts it off. */
export interface ExtensionConnection {
  id: number;
  userId: number;
  /** What the extension calls its browser ("Chrome"); shown to the learner only. */
  browser: string;
  createdAt: Date;
  lastUsedAt: Date;
}

export interface ExtensionConnectionRepository {
  create(userId: number, browser: string): Promise<ExtensionConnection>;
  findById(id: number): Promise<ExtensionConnection | null>;
  listForUser(userId: number): Promise<ExtensionConnection[]>;
  /** False when this learner has no such connection. */
  remove(id: number, userId: number): Promise<boolean>;
  touch(id: number): Promise<void>;
}
