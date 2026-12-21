/**
 * Whether a track of the lesson recording seems broken, from when each side was last heard.
 * A warning never stops the recording: it tells the learner what to check, and leaves by itself
 * once that side is heard again.
 */

/** Nothing at all from a side in this long after the start: the share has no sound, or the mic is off. */
export const FIRST_SOUND_MS = 30_000;
/** A side silent this long while the other kept talking. Shorter would flag every long explanation. */
export const QUIET_MS = 90_000;

export type TrackId = "teacher" | "me" | "room";
export type SilenceWarning = "never" | "quiet" | "ended";

export interface TrackState {
  /** When speech was last heard on this track; missing = not yet. */
  lastHeardAt?: number;
  /** Sharing stopped, or the microphone went away. */
  ended?: boolean;
}

export function silenceWarnings(input: {
  startedAt: number;
  now: number;
  tracks: Partial<Record<TrackId, TrackState>>;
}): Partial<Record<TrackId, SilenceWarning>> {
  const { now, startedAt, tracks } = input;
  const entries = Object.entries(tracks) as [TrackId, TrackState][];
  const warnings: Partial<Record<TrackId, SilenceWarning>> = {};
  for (const [id, track] of entries) {
    if (track.ended) {
      warnings[id] = "ended";
      continue;
    }
    if (track.lastHeardAt === undefined) {
      if (now - startedAt >= FIRST_SOUND_MS) warnings[id] = "never";
      continue;
    }
    const heardAt = track.lastHeardAt;
    if (entries.length === 1) {
      // One microphone hears both people: a room this silent for this long is not a lesson.
      if (now - heardAt >= QUIET_MS * 2) warnings[id] = "quiet";
      continue;
    }
    // The other side still talking is what tells a dead track from a pause in the lesson.
    const othersStillTalk = entries.some(
      ([other, o]) =>
        other !== id && o.lastHeardAt !== undefined && o.lastHeardAt > heardAt && now - o.lastHeardAt < QUIET_MS,
    );
    if (now - heardAt >= QUIET_MS && othersStillTalk) warnings[id] = "quiet";
  }
  return warnings;
}
