import { isApiError } from "../lib/api-error";
import { ownTone, pickOffered, voiceName } from "../lib/talk-choices";
import type { TalkDetail, TalkHistory } from "../lib/talk-types";
import type { Language } from "./language";
import type { DeviceStorage, Pages, Presence, Speakers } from "./ports";
import type { Practice } from "./practice";
import type { SettingsScreen } from "./settings";
import { createStore, type Store } from "./store";
import type { StudyWay } from "./study-way";
import type { TalkApi } from "./talk-api";
import type { CallMicrophone } from "./voice-ports";

// The choices stick per device.
const VOICE_KEY = "talk.voice";
const TONE_KEY = "talk.tone";
const LIVE_MISTAKES_KEY = "talk.liveMistakes";

/** Until the learner picks, it goes on in the language of the last one. */
export function practisedLang(
  learning: readonly string[] = [],
  chosen: string | undefined,
  earlier: readonly { lang: string }[] = [],
): string | undefined {
  return [chosen, earlier[0]?.lang, learning[0]].find((code) => code !== undefined && learning.includes(code));
}

export interface TalkState {
  history: TalkHistory | null;
  loadFailed: boolean;
  stage: "setup" | "call" | "review";
  detail: TalkDetail | null;
  noticeKey: string | null;
  /** The earlier talk whose review is on its way. */
  opening: string | null;
  /** None is a free talk: the topic is a suggestion, never a step to get through. */
  scene: string | null;
  /** One of ours or the learner's own words. */
  tone: string | null;
  chosenVoice: string | null;
  chosenLang: string | undefined;
  /** Beginners can turn the live marks off so the talk keeps flowing. */
  liveMistakes: boolean;
  /** The voice whose sample is on its way. */
  sampling: string | null;
  sampleFailed: boolean;
}

export interface Talk extends Store<TalkState> {
  /** `linked`: the talk a link leads to. */
  open: (linked: string | null) => Promise<void>;
  lang: () => string | undefined;
  chooseLang: (lang: string | undefined) => void;
  /** Chosen again, it is taken back. */
  chooseScene: (scene: string) => void;
  /** Older talks may carry a typed topic, shown as written. */
  topicName: (topic: string) => string;
  /** The topics of the Path that are no scene already; the call takes them by name. */
  ownTopics: () => string[];
  chooseTone: (tone: string | null) => void;
  /** The tone in the learner's own words; empty when it is one of ours. */
  typedTone: () => string;
  voice: () => string | undefined;
  isVoicePickable: () => boolean;
  chooseVoice: (voice: string) => void;
  hearVoice: (voice: string) => Promise<void>;
  setLiveMistakes: (on: boolean) => void;
  /** What the tutor will do with the settings as they stand, so nothing chosen in the sheet is hidden. */
  summary: () => string;
  begin: () => void;
  finish: (detail: TalkDetail) => void;
  micDenied: () => void;
  review: (id: string) => Promise<void>;
  toSetup: () => Promise<void>;
  stop: () => void;
}

/** Talking to the tutor: what is chosen for the talk, the way to the call and to its review. */
export function createTalk(ports: {
  talkApi: Pick<TalkApi, "detail" | "history" | "voiceSample">;
  callMicrophone: Pick<CallMicrophone, "release">;
  speakers: Speakers;
  storage: DeviceStorage;
  presence: Pick<Presence, "follow">;
  pages: Pick<Pages, "replace">;
  practice: Pick<Practice, "step">;
  language: Pick<Language, "t">;
  settings: Pick<SettingsScreen, "get">;
  studyWay: Pick<StudyWay, "topicName" | "topics">;
}): Talk {
  const { talkApi, callMicrophone, storage, presence, pages, practice, language, settings, studyWay } = ports;
  const { t } = language;
  const { get, set, subscribe } = createStore<TalkState>({
    history: null,
    loadFailed: false,
    stage: "setup",
    detail: null,
    noticeKey: null,
    opening: null,
    scene: null,
    tone: storage.get(TONE_KEY)?.trim() ? storage.get(TONE_KEY) : null,
    chosenVoice: storage.get(VOICE_KEY),
    chosenLang: undefined,
    liveMistakes: storage.get(LIVE_MISTAKES_KEY) !== "0",
    sampling: null,
    sampleFailed: false,
  });
  // Two voices at once tell the learner nothing: a new sample stops the one before it.
  const speaker = ports.speakers.open();
  const samples = new Map<string, Blob>();

  const lang = () => practisedLang(settings.get().settings?.learningLangs, get().chosenLang, get().history?.items);
  const typedTone = () => ownTone(get().tone, get().history?.tones ?? []);
  function topicName(topic: string): string {
    return get().history?.scenes.includes(topic) ? t(`web.talk.scene.${topic}`) : topic;
  }
  function voice(): string | undefined {
    const offered = get().history?.voices ?? [];
    return pickOffered<string>(get().chosenVoice, offered, offered[0] ?? "") || undefined;
  }
  function isVoicePickable(): boolean {
    const { voices = [], fixedVoiceLangs = [] } = get().history ?? {};
    return voices.length > 1 && !fixedVoiceLangs.includes(lang() ?? "");
  }

  async function load(): Promise<void> {
    try {
      const history = await talkApi.history();
      set({ history });
      if (history.limited) set({ noticeKey: "web.talk.limitReached" });
    } catch (error) {
      // An old link must not advertise a talk this person cannot start.
      if (isApiError(error) && error.code === "feature_locked") pages.replace("/learn/");
      else set({ loadFailed: true });
    }
  }
  const showReview = (detail: TalkDetail) => set({ detail, stage: "review" });
  async function review(id: string): Promise<void> {
    set({ opening: id });
    try {
      showReview(await talkApi.detail(id));
    } catch {
      set({ noticeKey: "web.common.error" });
    } finally {
      set({ opening: null });
    }
  }

  // The microphone stays open between calls so iOS does not ask again, but never while nobody is talking.
  const unfollow = presence.follow((here) => {
    if (!here && get().stage !== "call") callMicrophone.release();
  });

  return {
    get,
    subscribe,
    lang,
    topicName,
    typedTone,
    voice,
    isVoicePickable,
    review,
    async open(linked) {
      await load();
      if (linked && get().history) await review(linked);
    },
    chooseLang: (chosenLang) => set({ chosenLang }),
    chooseScene: (scene) => set({ scene: get().scene === scene ? null : scene }),
    ownTopics: () =>
      studyWay
        .topics()
        .filter((topic) => !get().history?.scenes.includes(topic))
        .map(studyWay.topicName),
    // Kept on the tap, not on "Start": the sheet is often closed without starting a talk.
    chooseTone(chosen) {
      const tone = chosen?.trim() ? chosen : null;
      set({ tone });
      storage.set(TONE_KEY, tone);
    },
    chooseVoice(chosenVoice) {
      set({ chosenVoice, sampleFailed: false });
      storage.set(VOICE_KEY, chosenVoice);
    },
    async hearVoice(name) {
      if (get().sampling === name) return;
      set({ sampling: name });
      try {
        const key = `${name}:${lang() ?? ""}`;
        const sample = samples.get(key) ?? (await talkApi.voiceSample(name, lang()));
        samples.set(key, sample);
        // Another voice was pressed meanwhile: that one is waited for.
        if (get().sampling === name) await speaker.play(sample, () => undefined);
      } catch {
        set({ sampleFailed: true });
      } finally {
        if (get().sampling === name) set({ sampling: null });
      }
    },
    setLiveMistakes(liveMistakes) {
      set({ liveMistakes });
      storage.set(LIVE_MISTAKES_KEY, liveMistakes ? "1" : "0");
    },
    summary() {
      const { scene, tone } = get();
      const chosen = voice();
      return [
        scene && topicName(scene),
        tone && (typedTone() || t(`web.talk.tone.${tone}`)),
        isVoicePickable() && chosen && voiceName(chosen),
      ]
        .filter(Boolean)
        .join(" · ");
    },
    begin() {
      set({ noticeKey: null, stage: "call" });
      practice.step("talk", "started");
    },
    finish(detail) {
      practice.step("talk", "finished");
      showReview(detail);
    },
    micDenied: () => set({ noticeKey: "web.talk.micDenied", stage: "setup" }),
    async toSetup() {
      set({ stage: "setup", detail: null });
      await load();
    },
    stop() {
      unfollow();
      speaker.stop();
      callMicrophone.release();
    },
  };
}
