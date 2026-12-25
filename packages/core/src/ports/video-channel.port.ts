export interface ChannelVideo {
  videoId: string;
  title: string;
  /** Null when the provider did not say (a live stream, a premiere). */
  durationSeconds: number | null;
  /** Null when the provider did not say; both are known for the newest videos only. */
  views: number | null;
  publishedAt: Date | null;
}

export interface VideoChannel {
  name: string;
  /** What the channel says about itself, in its own words. */
  description: string;
  avatarUrl: string | null;
  /** Newest first. */
  videos: ChannelVideo[];
}

/** One channel of a video provider, read in the language it speaks so that titles stay the original ones. */
export interface VideoChannelPort {
  read(channelId: string, lang: string): Promise<VideoChannel>;
}

export interface ChannelLinkPort {
  /** The id of the channel behind what a person pasted: its address, its @name or one of its videos; null for none. */
  resolve(link: string): Promise<string | null>;
}
