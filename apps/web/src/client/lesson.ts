import { isApiError } from "../lib/api-error";
import type { LessonHistory, LessonSource } from "../lib/lesson-types";
import type { TalkDetail } from "../lib/talk-types";
import type { Language } from "./language";
import type { LessonApi } from "./lesson-api";
import { createLessonRecording, type LessonRecording, recordingWarnings } from "./lesson-recording";
import type { DeviceStorage, Presence } from "./ports";
import type { Practice } from "./practice";
import type { SettingsScreen } from "./settings";
import { createStore, type Store } from "./store";
import { practisedLang } from "./talk";
import type { Attention, LessonEars } from "./voice-ports";

const SOURCE_KEY = "lesson.source";
const SOURCES: readonly string[] = ["tab", "screen", "mic"] satisfies LessonSource[];

export interface LessonState {
  history: LessonHistory | null;
  /** The learner has no lessons at all. */
  locked: boolean;
  loadFailed: boolean;
  stage: "setup" | "recording" | "review";
  detail: TalkDetail | null;
  noticeKey: string | null;
  /** The earlier lesson whose review is on its way. */
  opening: string | null;
  source: LessonSource;
  chosenLang: string | undefined;
}

export interface Lesson extends Store<LessonState> {
  recording: LessonRecording;
  /** `linked`: the lesson a link leads to. */
  open: (linked: string | null) => Promise<void>;
  offers: (source: LessonSource) => boolean;
  chooseSource: (source: LessonSource) => void;
  lang: () => string | undefined;
  chooseLang: (lang: string | undefined) => void;
  /** Straight from the tap. */
  begin: () => Promise<void>;
  review: (id: string) => Promise<void>;
  toSetup: () => Promise<void>;
  stop: () => void;
}

/** A lesson with a human teacher: recorded, written down and reviewed. */
export function createLesson(ports: {
  lessonApi: LessonApi;
  lessonEars: LessonEars;
  attention: Attention;
  presence: Pick<Presence, "follow" | "here">;
  storage: DeviceStorage;
  practice: Pick<Practice, "step">;
  language: Pick<Language, "t">;
  settings: Pick<SettingsScreen, "get">;
}): Lesson {
  const { lessonApi, lessonEars, attention, presence, storage, practice, language, settings } = ports;
  const offers = (source: LessonSource) => source === "mic" || lessonEars.hearsOthers();

  /** Where the last lesson was, on this device: most learners always use the same place. */
  function usualSource(): LessonSource {
    const kept = storage.get(SOURCE_KEY) as LessonSource;
    if (SOURCES.includes(kept) && offers(kept)) return kept;
    return offers("tab") ? "tab" : "mic";
  }
  const { get, set, subscribe } = createStore<LessonState>({
    history: null,
    locked: false,
    loadFailed: false,
    stage: "setup",
    detail: null,
    noticeKey: null,
    opening: null,
    source: usualSource(),
    chosenLang: undefined,
  });
  const recording = createLessonRecording(ports, (detail) => {
    practice.step("lesson", "finished");
    set({ detail, stage: "review" });
  });
  const lang = () => practisedLang(settings.get().settings?.learningLangs, get().chosenLang, get().history?.items);

  async function load(): Promise<void> {
    try {
      set({ history: await lessonApi.history() });
    } catch (error) {
      set(isApiError(error) && error.code === "feature_locked" ? { locked: true } : { loadFailed: true });
    }
  }
  async function review(id: string): Promise<void> {
    set({ opening: id });
    try {
      set({ detail: await lessonApi.detail(id), stage: "review" });
    } catch {
      set({ noticeKey: "web.common.error" });
    } finally {
      set({ opening: null });
    }
  }

  // The learner sits in the lesson's own tab, not here: a warning on this page alone would go unseen.
  const notified = new Set<string>();
  let warned: string | null = null;
  function warnAway(): void {
    if (warned === null || presence.here()) {
      attention.title(null);
      if (warned === null) notified.clear();
      return;
    }
    const title = language.t("web.lesson.titleWarn");
    attention.title(title);
    if (!notified.has(warned) && attention.notify(title, language.t(warned))) notified.add(warned);
  }
  const unfollow = [
    presence.follow(warnAway),
    recording.subscribe(() => {
      const [track, kind] = Object.entries(recordingWarnings(recording.get()))[0] ?? [];
      const now = track && kind ? `web.lesson.warn.${track}.${kind}` : null;
      if (now === warned) return;
      warned = now;
      warnAway();
    }),
  ];

  return {
    get,
    subscribe,
    recording,
    offers,
    lang,
    review,
    async open(linked) {
      await load();
      if (linked && get().history) await review(linked);
    },
    chooseSource(source) {
      set({ source });
      storage.set(SOURCE_KEY, source);
    },
    chooseLang: (chosenLang) => set({ chosenLang }),
    async begin() {
      set({ noticeKey: null });
      const maxMs = (get().history?.maxLessonMin ?? 60) * 60_000;
      const failed = await recording.start(get().source, lang(), maxMs);
      if (failed === "lesson_limit") return load();
      if (failed) return set({ noticeKey: failed === "failed" ? "web.common.error" : `web.lesson.error.${failed}` });
      set({ stage: "recording" });
      practice.step("lesson", "started");
      attention.ask();
    },
    async toSetup() {
      set({ stage: "setup", detail: null });
      await load();
    },
    stop() {
      for (const end of unfollow) end();
      recording.stop();
      attention.title(null);
    },
  };
}
