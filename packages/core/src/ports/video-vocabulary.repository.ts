/**
 * Port interface for Video Vocabulary Repository.
 */

import type { FoundVideo } from "./video-search.port.js";

export interface VideoProcess {
  id: number;
  userId: number;
  videoId: string;
  videoUrl: string;
  title: string | null;
  channel: string | null;
  durationSeconds: number | null;
  language: string;
  transcriptType: string | null;
  status: "pending" | "processing" | "completed" | "failed";
  errorMessage: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface VideoPhrase {
  id: number;
  videoProcessId: number;
  phrase: string;
  nativeTranslation: string | null;
  emoji: string | null;
  phraseType: string | null;
  level: string | null;
  context: string | null;
  timestampSeconds: number | null;
  sortOrder: number;
  savedEntryId: number | null;
  createdAt: Date;
}

export interface CreateVideoProcessInput {
  userId: number;
  videoId: string;
  videoUrl: string;
  title?: string;
  channel?: string;
  durationSeconds?: number;
  language: string;
  transcriptType?: string;
  /** The one-off onboarding trial video — excluded from the plan allowance. */
  isTrial?: boolean;
}

export interface SaveVideoPhraseInput {
  phrase: string;
  nativeTranslation?: string;
  phraseType?: string;
  level?: string;
  context?: string;
  timestampSeconds?: number;
  sortOrder: number;
}

export interface CreatorProfile {
  language: string;
  creatorId: string;
  avatarUrl: string | null;
  /** The channel's own words; null when it was never read. */
  description: string | null;
}

export interface CreatorAbout {
  language: string;
  creatorId: string;
  readerLang: string;
  /** Empty when there was nothing to say. */
  about: string;
}

/** The videos chosen for one day; one row per learning language, the next day replaces it. */
export interface FreshVideosDay {
  language: string;
  /** `YYYY-MM-DD`, UTC. */
  day: string;
  videos: FoundVideo[];
}

export interface VideoVocabularyRepository {
  createProcess(input: CreateVideoProcessInput): Promise<VideoProcess>;
  updateProcessStatus(
    processId: number,
    status: "pending" | "processing" | "completed" | "failed",
    errorMessage?: string,
  ): Promise<void>;
  /** Language on create is a guess from user settings; refine it once the real transcript language is known. */
  updateProcessLanguage(processId: number, language: string): Promise<void>;
  expireStaleProcesses(maxAgeMinutes: number): Promise<number>;
  findProcessById(processId: number): Promise<VideoProcess | null>;
  findProcessByUserAndVideo(userId: number, videoId: string): Promise<VideoProcess | null>;
  findProcessesByUser(
    userId: number,
    page?: number,
    pageSize?: number,
    hidden?: VideoProcess["status"][],
  ): Promise<VideoProcess[]>;
  countProcessesByUser(userId: number, hidden?: VideoProcess["status"][]): Promise<number>;
  /** Completed videos this month, excluding the onboarding trial. */
  getMonthlyUsageCount(userId: number, yearMonth: string): Promise<number>;
  /** Completed videos since `since`, excluding the onboarding trial. */
  getLifetimeUsageCount(userId: number, since: Date): Promise<number>;
  /** Whether the user has already spent their one free onboarding trial video. */
  hasCompletedTrial(userId: number): Promise<boolean>;
  savePhrases(processId: number, phrases: SaveVideoPhraseInput[]): Promise<void>;
  findPhrasesByProcess(processId: number, offset?: number, limit?: number): Promise<VideoPhrase[]>;
  countPhrasesByProcess(processId: number): Promise<number>;
  findPhraseById(phraseId: number): Promise<VideoPhrase | null>;
  markPhraseSaved(phraseId: number, entryId: number): Promise<void>;
  findKnownPhrasesByUser(userId: number, language: string, excludeProcessId?: number): Promise<string[]>;
  findCachedTranscript(
    videoId: string,
    language: string,
  ): Promise<{ transcript: string; transcriptType: string | null } | null>;
  findCreatorProfiles(languages: string[]): Promise<CreatorProfile[]>;
  saveCreatorProfile(profile: CreatorProfile): Promise<void>;
  findCreatorAbouts(languages: string[], readerLang: string): Promise<CreatorAbout[]>;
  saveCreatorAbouts(abouts: CreatorAbout[]): Promise<void>;
  findFreshVideos(languages: string[]): Promise<FreshVideosDay[]>;
  saveFreshVideos(day: FreshVideosDay): Promise<void>;
  /** A video's title in another language, shared by everyone who meets the same title. */
  findTitleTranslation(title: string, targetLang: string): Promise<string | null>;
  saveTitleTranslation(title: string, targetLang: string, translation: string): Promise<void>;
  cacheTranscript(videoId: string, language: string, transcript: string, transcriptType?: string): Promise<void>;
}
