import { ApiError, request } from "./api";
import type { CapturedPhrase, LessonSource } from "./lesson-capture";
import type { TrackId } from "./lesson-silence";
import type { TalkDetail } from "./talk-api";
import type { TalkMistake } from "./talk-transcript";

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

async function sendPhrase(id: string, track: TrackId, phrase: CapturedPhrase): Promise<LessonLine | null> {
  const response = await fetch(`/api/lessons/${id}/chunk?channel=${track}&offsetMs=${phrase.offsetMs}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "audio/wav" },
    body: phrase.wav,
  });
  if (!response.ok) throw new ApiError(response.status, await response.json().catch(() => ({})));
  return ((await response.json()) as { line: LessonLine | null }).line;
}

export const lessonApi = {
  history: () => request<LessonHistory>("GET", "/lessons"),
  detail: (id: string) => request<TalkDetail>("GET", `/lessons/${id}`),
  start: (body: { source: LessonSource; lang?: string }) =>
    request<{ id: string; lang: string; source: LessonSource }>("POST", "/lessons", body),
  phrase: sendPhrase,
  end: (id: string) => request<TalkDetail>("POST", `/lessons/${id}/end`, {}),
};
