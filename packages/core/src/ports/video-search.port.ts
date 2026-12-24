/** A video a search turned up, before anyone has asked for its transcript. */
export interface FoundVideo {
  videoId: string;
  title: string;
  channel: string;
  /** Null when the provider did not say (a live stream, a premiere). */
  durationSeconds: number | null;
  /** Null when the provider did not say. */
  views: number | null;
  channelAvatarUrl: string | null;
}

/** Search a video provider for captioned videos spoken in `lang`. */
export interface VideoSearchPort {
  search(query: string, lang: string): Promise<FoundVideo[]>;
}
