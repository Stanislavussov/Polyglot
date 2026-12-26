import type { CapturedPhrase, LessonHistory, LessonLine, LessonSource, TrackId } from "../lib/lesson-types";
import type { TalkDetail } from "../lib/talk-types";
import type { Server } from "./ports";

export function createLessonApi(server: Server) {
  return {
    history: () => server.request<LessonHistory>("GET", "/lessons"),
    detail: (id: string) => server.request<TalkDetail>("GET", `/lessons/${id}`),
    start: (body: { source: LessonSource; lang?: string }) =>
      server.request<{ id: string; lang: string; source: LessonSource }>("POST", "/lessons", body),
    phrase: async (id: string, track: TrackId, phrase: CapturedPhrase): Promise<LessonLine | null> => {
      const path = `/lessons/${id}/chunk?channel=${track}&offsetMs=${phrase.offsetMs}`;
      return (await server.upload<{ line: LessonLine | null }>(path, "audio/wav", phrase.wav)).line;
    },
    end: (id: string) => server.request<TalkDetail>("POST", `/lessons/${id}/end`, {}),
  };
}

export type LessonApi = ReturnType<typeof createLessonApi>;
