/** What learners like of the videos and channels offered to them, and the channels they offer each other. */

export interface ChannelRecommendation {
  /** The language the channel speaks. */
  language: string;
  channelId: string;
  name: string;
  /** Whether it passed the check. A refused one is kept so that nobody pays for checking it again. */
  fit: boolean;
  /** Which version of the check answered (`CHANNEL_CHECK_VERSION`). */
  checkVersion: number;
}

/** `targetId` is YouTube's own id of a video or a channel; the two never look alike. */
export interface VideoFeedbackRepository {
  findLikes(userId: number): Promise<string[]>;
  saveLike(userId: number, targetId: string): Promise<void>;
  removeLike(userId: number, targetId: string): Promise<void>;
  /** How many learners like each of these; one that nobody likes is left out. */
  countLikes(targetIds: string[]): Promise<Map<string, number>>;
  /** Those that passed the check, newest first. */
  findRecommendedChannels(languages: string[]): Promise<ChannelRecommendation[]>;
  findRecommendation(language: string, channelId: string): Promise<ChannelRecommendation | null>;
  /** A channel refused before is overwritten by its new check; one on offer stays as it is. */
  saveRecommendation(userId: number, recommendation: ChannelRecommendation): Promise<void>;
  countRecommendationsSince(userId: number, since: Date): Promise<number>;
}
