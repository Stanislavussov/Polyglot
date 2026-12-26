import type { TalkMistake } from "./talk-transcript";

export type LessonSource = "tab" | "screen" | "mic";
export type TrackId = "teacher" | "me" | "room";

export interface CapturedPhrase {
  wav: Blob;
  offsetMs: number;
  seconds: number;
}

export interface LessonHistory {
  /** Lessons still to record this month; null = no cap, 0 = none left or none in this plan. */
  lessonsLeft: number | null;
  /** The plan's lessons a month; 0 = lessons are not in this plan, null = no cap. */
  lessonLimit: number | null;
  /** One lesson records for at most this long. */
  maxLessonMin: number;
  items: {
    id: string;
    lang: string;
    status: "live" | "ended" | "reviewed";
    speechSec: number;
    startedAt: string;
    turnCount: number;
    mistakeCount: number;
  }[];
}

export interface LessonLine {
  turnId: number;
  role: "user" | "assistant";
  text: string;
  mistakes: TalkMistake[];
}

export type CaptureFailure = "share_cancelled" | "no_share_audio" | "mic_denied" | "unsupported";

export class LessonCaptureError extends Error {
  constructor(readonly reason: CaptureFailure) {
    super(reason);
    this.name = "LessonCaptureError";
  }
}
