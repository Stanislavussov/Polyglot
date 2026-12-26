import type { TalkEvent } from "../lib/talk-transcript";
import type { MistakeCard, MistakesPage, TalkDetail, TalkHistory } from "../lib/talk-types";
import type { Server } from "./ports";

export function createTalkApi(server: Server) {
  const stream = async (path: string, body: Blob | object, onEvent: (event: TalkEvent) => void): Promise<void> => {
    await server.stream<TalkEvent, never>(path, body, (event) => onEvent(event));
  };
  return {
    history: () => server.request<TalkHistory>("GET", "/conversations"),
    detail: (id: string) => server.request<TalkDetail>("GET", `/conversation/${id}`),
    voiceSample: (voice: string, lang?: string): Promise<Blob> =>
      server.sound(
        `/conversation/voices/${encodeURIComponent(voice)}/sample${lang ? `?lang=${encodeURIComponent(lang)}` : ""}`,
      ),
    start: (
      body: { topic: string | null; tone?: string | null; voice?: string; lang?: string },
      onEvent: (event: TalkEvent) => void,
    ) => stream("/conversation", body, onEvent),
    turn: (
      id: string,
      wav: Blob,
      flags: { merge: boolean; final: boolean; over: boolean },
      onEvent: (event: TalkEvent) => void,
    ) =>
      stream(
        `/conversation/${id}/turn?merge=${flags.merge ? 1 : 0}&final=${flags.final ? 1 : 0}&over=${flags.over ? 1 : 0}`,
        wav,
        onEvent,
      ),
    reply: (id: string, onEvent: (event: TalkEvent) => void) => stream(`/conversation/${id}/reply`, {}, onEvent),
    help: (id: string, onEvent: (event: TalkEvent) => void) => stream(`/conversation/${id}/help`, {}, onEvent),
    end: (id: string) => server.request<TalkDetail>("POST", `/conversation/${id}/end`, {}),
    mistakes: (query: { source?: "conversation" | "grammar_check"; resolved?: boolean; offset?: number } = {}) => {
      const params = new URLSearchParams();
      if (query.source) params.set("source", query.source);
      if (query.resolved) params.set("resolved", "1");
      if (query.offset) params.set("offset", String(query.offset));
      const search = params.toString();
      return server.request<MistakesPage>("GET", `/mistakes${search ? `?${search}` : ""}`);
    },
    dueMistakes: () =>
      server.request<{ dueCount: number; resolveStreak: number; items: MistakeCard[] }>("GET", "/mistakes/due"),
    answerMistake: (id: number, knew: boolean) =>
      server.request<{ resolved: boolean; streak: number }>("POST", `/mistakes/${id}/answer`, { knew }),
  };
}

export type TalkApi = ReturnType<typeof createTalkApi>;
