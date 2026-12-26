import { isApiError } from "../lib/api-error";
import { browserZone } from "../lib/browser-zone";
import { inviteTokenIn } from "../lib/invite-link";
import { MAX_LEARNING_LANGS } from "../lib/learning-langs";
import type { Settings, TranslateResult } from "../lib/types";
import { type DemoWord, demoWords, languageOfWord, resumeStep, type WelcomeStep } from "../lib/welcome-steps";
import type { Api } from "./api";
import type { Learner } from "./learner";
import type { Pages } from "./ports";
import type { SettingsScreen } from "./settings";
import { createStore, type Store } from "./store";

export interface WelcomeState {
  step: WelcomeStep;
  starting: boolean;
  learning: readonly string[];
  tooMany: boolean;
  busy: boolean;
  failed: boolean;
  hookWords: DemoWord[];
  demoCards: TranslateResult[];
  trial: { days: number; words: number; extraDays: number } | null;
  /** Who sent the link that waits after these steps, and the language of its word. */
  inviter: { name: string; word: boolean; wordLang: string | null } | null;
}

/** The first steps of whoever has just come. */
export interface Welcome extends Store<WelcomeState> {
  load: () => Promise<void>;
  learnable: () => Settings["languages"];
  chooseNative: (code: string) => Promise<void>;
  toggle: (code: string) => void;
  saveLearning: () => Promise<void>;
  openDemo: () => Promise<void>;
  finish: () => Promise<void>;
  back: (step: WelcomeStep) => void;
  /** The levels save by themselves; the way on waits for them. */
  wait: (busy: boolean) => void;
}

/** `next`: what waits after them. `inSheet`: whoever skipped them takes them over the page they are on. */
export function createWelcome(
  ports: {
    api: Pick<Api, "completeOnboarding" | "onboarding" | "onboardingStep" | "openFriendInvite">;
    settings: Pick<SettingsScreen, "get" | "save">;
    learner: Pick<Learner, "refresh">;
    pages: Pick<Pages, "replace">;
  },
  { next, inSheet = false }: { next: string; inSheet?: boolean },
): Welcome {
  const { api, settings, learner, pages } = ports;
  const { get, set, subscribe } = createStore<WelcomeState>({
    step: "native",
    starting: true,
    learning: [],
    tooMany: false,
    busy: false,
    failed: false,
    hookWords: [],
    demoCards: [],
    trial: null,
    inviter: null,
  });
  const now = () => settings.get().settings;
  const learnable = () => now()?.languages.filter(({ code }) => code !== now()?.nativeLang) ?? [];

  async function run(action: () => Promise<void>): Promise<void> {
    set({ busy: true, failed: false });
    try {
      await action();
    } catch {
      set({ failed: true });
    } finally {
      set({ busy: false });
    }
  }

  const interfaceFor = (code: string): string =>
    now()?.interfaceLanguages.includes(code) ? code : (now()?.interfaceLang ?? "en");
  const saveLearned = () => settings.save({ learningLangs: [...get().learning] });
  const demoOf = (status: Awaited<ReturnType<Api["onboarding"]>>) => ({
    hookWords: demoWords(status.hookWords),
    demoCards: status.demoCards,
  });

  /** The level, the demo and other languages wait in the first steps on the start page. */
  async function finishQuickly(): Promise<void> {
    await saveLearned();
    await api.completeOnboarding(true);
    pages.replace(next);
  }

  async function findInviter(): Promise<void> {
    const token = inviteTokenIn(next);
    // A dead link or no answer: the usual steps.
    const answer = token ? await api.openFriendInvite(token).catch(() => null) : null;
    if (!answer || answer.status === "expired") return;
    const { inviter, word } = answer;
    set({ inviter: { name: inviter.nickname, word: word !== null, wordLang: word?.sourceLang ?? null } });
  }

  return {
    get,
    subscribe,
    learnable,
    back: (step) => set({ step }),
    wait: (busy) => set({ busy }),
    async load() {
      set({ learning: now()?.learningLangs ?? [] });
      const status = await api.onboarding().catch(() => null);
      if (status && !status.onboarded) await findInviter();
      // Onboarded at step 2: a friend's link brought them in, and the rest of the steps is still ahead.
      const goesOn = !get().inviter && status && (!status.onboarded || status.step === 2);
      const step = goesOn ? resumeStep(status.step, [...get().learning]) : "native";
      // Announcing "native" unconditionally rewound a learner's saved step on every reload.
      if (step === "native") void api.onboardingStep("native").catch(() => undefined);
      set({ step, starting: false, ...(step === "demo" && status && demoOf(status)) });
    },
    chooseNative: (code) =>
      // The bot derives the interface language from the native one; the web does the same.
      run(async () => {
        await settings.save({
          nativeLang: code,
          interfaceLang: interfaceFor(code),
          timezone: browserZone() ?? undefined,
        });
        set({ learning: (now()?.learningLangs ?? []).filter((one) => one !== code) });
        const { inviter } = get();
        if (inviter) {
          const offered = learnable().map((language) => language.code);
          const known = languageOfWord(inviter.wordLang, code, offered);
          if (get().learning.length === 0 && known) set({ learning: [known] });
          if (get().learning.length > 0) return finishQuickly();
        }
        await api.onboardingStep("languages");
        set({ step: "languages" });
      }),
    toggle(code) {
      const { learning } = get();
      if (learning.includes(code)) set({ tooMany: false, learning: learning.filter((one) => one !== code) });
      else if (learning.length >= MAX_LEARNING_LANGS) set({ tooMany: true });
      else set({ tooMany: false, learning: [...learning, code] });
    },
    saveLearning: () =>
      run(async () => {
        if (get().inviter) return finishQuickly();
        await saveLearned();
        set({ step: "levels" });
      }),
    openDemo: () =>
      run(async () => {
        await api.onboardingStep("demo");
        set({ ...demoOf(await api.onboarding()), step: "demo" });
      }),
    finish: () =>
      run(async () => {
        try {
          const { trial } = await api.completeOnboarding();
          set({ trial, step: "done" });
          // The page under the sheet stays: its list ticks the step.
          if (inSheet) void learner.refresh();
        } catch (error) {
          // The languages never reached the server: ask for them again rather than finish without them.
          if (!(isApiError(error) && error.code === "languages_missing")) throw error;
          set({ step: now()?.nativeLang ? "languages" : "native" });
        }
      }),
  };
}
