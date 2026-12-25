export interface TranscriptSegment {
  text: string;
  /** Start time in seconds */
  offset: number;
  /** Duration in seconds */
  duration: number;
}

export interface TranscriptResult {
  /** Full transcript text (all segments joined) */
  text: string;
  /** Individual segments with timestamps */
  segments: TranscriptSegment[];
  /** Whether subtitles are manual or auto-generated */
  type: "manual" | "auto-generated";
  /** Language code of the transcript */
  language: string;
}

export interface VideoMetadata {
  videoId: string;
  title: string;
  channel: string;
  /** Duration in seconds (0 if unknown) */
  durationSeconds: number;
}

export interface SearchedVideo {
  videoId: string;
  title: string;
  channel: string;
  /** Null when YouTube shows no length (a live stream, a premiere). */
  durationSeconds: number | null;
  /** Null when the provider did not say. */
  views: number | null;
  channelAvatarUrl: string | null;
}

export interface ChannelPage {
  name: string;
  description: string;
  avatarUrl: string | null;
  /** Newest first, without Shorts. */
  videos: {
    videoId: string;
    title: string;
    durationSeconds: number | null;
    /** Null for all but the newest fifteen. */
    views: number | null;
    publishedAt: Date | null;
  }[];
}
