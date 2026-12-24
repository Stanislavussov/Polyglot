import { ApiError, fetchAudio, readNdjson, request } from "./api";
import type { TalkEvent, TalkMistake } from "./talk-transcript";

export interface TalkReview {
  summary: string;
  naturalPhrases: { phrase: string; meaning: string }[];
  newWords: { phrase: string; meaning: string }[];
}

export interface TalkDetail {
  id: string;
  lang: string;
  topic: string | null;
  status: "live" | "ended" | "reviewed";
  speechSec: number;
  startedAt: string;
  review: TalkReview | null;
  turns: { id: number; role: "user" | "assistant"; text: string }[];
  mistakes: (TalkMistake & { turnId: number | null })[];
}

export interface TalkHistory {
  /** Null = no monthly cap. */
  remainingSec: number | null;
  limited: boolean;
  voices: string[];
  /** Everyday situations the tutor can play; a session whose topic is one of them is named by it. */
  scenes: string[];
  /** Ways the tutor can talk; none picked is the default tone. */
  tones: string[];
  maxToneChars: number;
  /** Languages that speak with one voice of their own: no voice to pick for them. */
  fixedVoiceLangs: string[];
  timing: { pauseMs: number; helpAfterMs: number; maxTurnSec: number };
  items: {
    id: string;
    lang: string;
    topic: string | null;
    status: "live" | "ended" | "reviewed";
    speechSec: number;
    startedAt: string;
    turnCount: number;
    mistakeCount: number;
  }[];
}

export interface MistakeCard {
  id: number;
  source: "conversation" | "grammar_check";
  sessionId: string | null;
  lang: string;
  context: string;
  fragment: string;
  correction: string;
  category: string;
  categoryLabel: string;
  explanation: string;
  example: string;
  streak: number;
  resolved: boolean;
  createdAt: string;
}

export interface MistakesPage {
  totals: { open: number; resolved: number };
  dueCount: number;
  resolveStreak: number;
  categories: { category: string; count: number; label: string }[];
  items: MistakeCard[];
  nextOffset: number | null;
}

/** POSTs and feeds each streamed event to `onEvent`; a refusal before the stream throws ApiError. */
async function stream(path: string, body: BodyInit | null, contentType: string, onEvent: (event: TalkEvent) => void) {
  const response = await fetch(`/api${path}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": contentType },
    body,
  });
  if (!response.ok) throw new ApiError(response.status, await response.json().catch(() => ({})));
  if (!response.body) throw new ApiError(500, {});
  await readNdjson<TalkEvent>(response.body, (event) => {
    onEvent(event);
    return false;
  });
}

export const talkApi = {
  history: () => request<TalkHistory>("GET", "/conversations"),
  detail: (id: string) => request<TalkDetail>("GET", `/conversation/${id}`),
  voiceSample: (voice: string, lang?: string): Promise<Blob> =>
    fetchAudio(
      `/api/conversation/voices/${encodeURIComponent(voice)}/sample${lang ? `?lang=${encodeURIComponent(lang)}` : ""}`,
    ),
  start: (
    body: { topic: string | null; tone?: string | null; voice?: string; lang?: string },
    onEvent: (event: TalkEvent) => void,
  ) => stream("/conversation", JSON.stringify(body), "application/json", onEvent),
  turn: (
    id: string,
    wav: Blob,
    flags: { merge: boolean; final: boolean; over: boolean },
    onEvent: (event: TalkEvent) => void,
  ) =>
    stream(
      `/conversation/${id}/turn?merge=${flags.merge ? 1 : 0}&final=${flags.final ? 1 : 0}&over=${flags.over ? 1 : 0}`,
      wav,
      "audio/wav",
      onEvent,
    ),
  reply: (id: string, onEvent: (event: TalkEvent) => void) =>
    stream(`/conversation/${id}/reply`, "{}", "application/json", onEvent),
  help: (id: string, onEvent: (event: TalkEvent) => void) =>
    stream(`/conversation/${id}/help`, "{}", "application/json", onEvent),
  end: (id: string) => request<TalkDetail>("POST", `/conversation/${id}/end`, {}),
  mistakes: (query: { source?: "conversation" | "grammar_check"; resolved?: boolean; offset?: number } = {}) => {
    const params = new URLSearchParams();
    if (query.source) params.set("source", query.source);
    if (query.resolved) params.set("resolved", "1");
    if (query.offset) params.set("offset", String(query.offset));
    const search = params.toString();
    return request<MistakesPage>("GET", `/mistakes${search ? `?${search}` : ""}`);
  },
  dueMistakes: () => request<{ dueCount: number; resolveStreak: number; items: MistakeCard[] }>("GET", "/mistakes/due"),
  answerMistake: (id: number, knew: boolean) =>
    request<{ resolved: boolean; streak: number }>("POST", `/mistakes/${id}/answer`, { knew }),
};
