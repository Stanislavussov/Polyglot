/** Sign-ins to the site that a person confirmed in the bot and the waiting page has not collected yet. */
export interface WebLoginRepository {
  approve(challenge: string, userId: number, expiresAt: Date): Promise<void>;
  /** The confirmed user, once: the approval is gone after this. null = not confirmed, collected or expired. */
  claim(challenge: string): Promise<number | null>;
}
