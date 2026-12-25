import type { ChannelRecommendation, VideoFeedbackRepository } from "@polyglot/core";
import { and, count, desc, eq, gte, inArray } from "drizzle-orm";
import { getDb } from "../connection.js";
import { videoChannelRecommendations, videoLikes } from "../schema.js";

const offered = {
  language: videoChannelRecommendations.language,
  channelId: videoChannelRecommendations.channelId,
  name: videoChannelRecommendations.name,
  fit: videoChannelRecommendations.fit,
  checkVersion: videoChannelRecommendations.checkVersion,
};

export const videoFeedbackRepository: VideoFeedbackRepository = {
  async findLikes(userId: number) {
    const rows = await getDb()
      .select({ targetId: videoLikes.targetId })
      .from(videoLikes)
      .where(eq(videoLikes.userId, userId));
    return rows.map(({ targetId }) => targetId);
  },

  async saveLike(userId: number, targetId: string) {
    await getDb().insert(videoLikes).values({ userId, targetId }).onConflictDoNothing();
  },

  async removeLike(userId: number, targetId: string) {
    await getDb()
      .delete(videoLikes)
      .where(and(eq(videoLikes.userId, userId), eq(videoLikes.targetId, targetId)));
  },

  async countLikes(targetIds: string[]) {
    const rows = await getDb()
      .select({ targetId: videoLikes.targetId, likes: count() })
      .from(videoLikes)
      .where(inArray(videoLikes.targetId, targetIds))
      .groupBy(videoLikes.targetId);
    return new Map(rows.map(({ targetId, likes }) => [targetId, likes]));
  },

  async findRecommendedChannels(languages: string[]) {
    return getDb()
      .select(offered)
      .from(videoChannelRecommendations)
      .where(and(inArray(videoChannelRecommendations.language, languages), videoChannelRecommendations.fit))
      .orderBy(desc(videoChannelRecommendations.createdAt));
  },

  async findRecommendation(language: string, channelId: string) {
    const [row] = await getDb()
      .select(offered)
      .from(videoChannelRecommendations)
      .where(
        and(eq(videoChannelRecommendations.language, language), eq(videoChannelRecommendations.channelId, channelId)),
      );
    return row ?? null;
  },

  async saveRecommendation(userId: number, recommendation: ChannelRecommendation) {
    await getDb()
      .insert(videoChannelRecommendations)
      .values({ userId, ...recommendation })
      .onConflictDoUpdate({
        target: [videoChannelRecommendations.language, videoChannelRecommendations.channelId],
        // The date too: a repeated check counts towards the learner's daily limit like a first one.
        set: { userId, ...recommendation, createdAt: new Date() },
        setWhere: eq(videoChannelRecommendations.fit, false),
      });
  },

  async countRecommendationsSince(userId: number, since: Date) {
    const [row] = await getDb()
      .select({ count: count() })
      .from(videoChannelRecommendations)
      .where(and(eq(videoChannelRecommendations.userId, userId), gte(videoChannelRecommendations.createdAt, since)));
    return row?.count ?? 0;
  },
};
