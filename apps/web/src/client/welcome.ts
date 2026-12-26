import { isApiError } from "../lib/api-error";
import { browserZone } from "../lib/browser-zone";
import { inviteTokenIn } from "../lib/invite-link";
import { games } from "../lib/learn-modes";
import { MAX_LEARNING_LANGS } from "../lib/learning-langs";
import { HOME, returnPath } from "../lib/return-path";
import type { GoalLevel, Settings, WelcomeEnding } from "../lib/types";
import { guessNative, languageOfWord, resumeStep, type WelcomeStep, welcomeSteps } from "../lib/welcome-steps";
import type { Access } from "./access";
import type { Api } from "./api";
import { createFirstRun, type FirstRun } from "./first-run";
import { createFirstWords, type FirstWords } from "./first-words";
import type { Language } from "./language";
import type { Learner } from "./learner";
import type { Pages, Texts } from "./ports";
import type { SettingsScreen } from "./settings";
import { createStore, onTurn, type Store } from "./store";
import { isOfferEnded } from "./welcome-offer";

export interface WelcomeState {
  step: WelcomeStep;
  starting: boolean;
  native: string | undefined;
  learning: readonly string[];
  levels: Readonly<Record<string, GoalLevel>>;
  /** Which of the languages is asked about. */
  levelIndex: number;
  tooMany: boolean;
  busy: boolean;
  failed: boolean;
  dealing: boolean;
  dealFailed: boolean;
  ending: WelcomeEnding | null;
  offerEnded: boolean;
  buyFailed: boolean;
  /** Who sent the link that waits after these steps, and the language of its word. */
  inviter: { name: string; word: boolean; wordLang: string | null } | null;
}

/** The first visit: languages, level, short games, then what was met in them and an offer for the first day. */
export interface Welcome extends Store<WelcomeState> {
  words: FirstWords;
  run: FirstRun;
  /** Silent until asked (owner, 2026-12-26). Its own switch: what is chosen here says nothing about the games outside. */
  soundOn: () => boolean;
  turnSound: (on: boolean) => void;
  start: () => Promise<void>;
  learnable: () => Settings["languages"];
  steps: () => readonly WelcomeStep[];
  levelLang: () => string;
  /** Where the end leads. */
  next: () => string;
  pickNative: (code: string) => void;
  toggle: (code: string) => void;
  saveLanguages: () => Promise<void>;
  pickLevel: (level: GoalLevel) => void;
  retryDeal: () => Promise<void>;
  back: () => void;
  skip: () => void;
  finish: () => Promise<void>;
  buy: () => Promise<void>;
  stop: () => void;
}

type WelcomePorts = Parameters<typeof createFirstWords>[0] &
  Parameters<typeof createFirstRun>[0] & {
    api: Pick<
      Api,
      "checkout" | "completeOnboarding" | "firstWords" | "onboarding" | "onboardingStep" | "openFriendInvite"
    >;
    access: Pick<Access, "of">;
    language: Pick<Language, "code">;
    learner: Pick<Learner, "refresh">;
    pages: Pick<Pages, "go">;
    settings: Pick<SettingsScreen, "get" | "save">;
    texts: Pick<Texts, "allOfDevice">;
  };

/** `search`: the query of the address, which says where the learner was going before these steps. */
export function createWelcome(ports: WelcomePorts, { search }: { search: string }): Welcome {
  const { access, api, language, learner, pages, settings, texts } = ports;
  const { get, set, subscribe } = createStore<WelcomeState>({
    step: "languages",
    starting: true,
    native: undefined,
    learning: [],
    levels: {},
    levelIndex: 0,
    tooMany: false,
    busy: false,
    failed: false,
    dealing: false,
    dealFailed: false,
    ending: null,
    offerEnded: false,
    buyFailed: false,
    inviter: null,
  });
  const saved = () => settings.get().settings;
  const sounds = createStore({ voice: false });
  const words = createFirstWords(ports, sounds);
  const run = createFirstRun(ports, {
    sounds,
    level: () => get().levels.en ?? saved()?.levels?.en,
    languages: () => get().learning,
    hintLang: () => get().native ?? language.code(),
  });

  const learnable = () => saved()?.languages.filter(({ code }) => code !== get().native) ?? [];
  const learnsEnglish = () => get().learning.includes("en");
  const steps = () => welcomeSteps(learnsEnglish() && access.of("run") !== "off");
  const levelLang = () => get().learning[get().levelIndex] ?? "";
  const target = returnPath(search);

  async function attempt(action: () => Promise<void>): Promise<void> {
    set({ busy: true, failed: false });
    try {
      await action();
    } catch {
      set({ failed: true });
    } finally {
      set({ busy: false });
    }
  }

  // The bot derives the interface language from the native one; the web does the same.
  const nativePatch = (code: string) => ({
    nativeLang: code,
    interfaceLang: saved()?.interfaceLanguages.includes(code) ? code : (saved()?.interfaceLang ?? "en"),
    timezone: browserZone() ?? undefined,
  });

  let nativeSaved: Promise<unknown> = Promise.resolve();
  /** Kept at once: it is also the language of the page. "Next" sends it once more, so a failure here costs nothing. */
  function saveNative(code: string): Promise<unknown> {
    nativeSaved = nativeSaved
      .then(() => settings.save(nativePatch(code)))
      // From here on a reload trusts what is saved, not the language of the device.
      .then(() => api.onboardingStep("languages"))
      .catch(() => undefined);
    return nativeSaved;
  }

  function suggestWordLang(): void {
    const { inviter, learning, native } = get();
    if (learning.length > 0 || !inviter || !native) return;
    const codes = learnable().map(({ code }) => code);
    const known = languageOfWord(inviter.wordLang, native, codes);
    if (known) set({ learning: [known] });
  }

  /** A language taken back since its level was picked: the server refuses a level for one not studied. */
  const studiedLevels = () =>
    Object.fromEntries(Object.entries(get().levels).filter(([lang]) => get().learning.includes(lang)));

  // The answer to a deal the learner walked away from must not move them.
  let deals = 0;
  async function openGames(newLevels: boolean): Promise<void> {
    deals += 1;
    const mine = deals;
    set({ step: "feed", dealing: true, dealFailed: false });
    try {
      // Before the words: they are dealt by the level, and the trial that says them aloud starts with this step.
      if (newLevels) await Promise.all([settings.save({ levels: studiedLevels() }), api.onboardingStep("demo")]);
      const dealt = await api.firstWords();
      if (mine !== deals) return;
      if (dealt.words) words.deal(dealt.words, dealt.audio);
      else afterWords();
    } catch {
      if (mine === deals) set({ dealFailed: true });
    } finally {
      if (mine === deals) set({ dealing: false });
    }
  }

  let completing: Promise<WelcomeEnding> | null = null;
  /** Asked for while the last word is still on show, so the end opens without a wait. */
  function complete(): Promise<WelcomeEnding> {
    completing ??= api.completeOnboarding().catch((error: unknown) => {
      completing = null;
      throw error;
    });
    return completing;
  }
  const completeAhead = () => void complete().catch(() => undefined);

  function finish(): Promise<void> {
    deals += 1;
    set({ step: "done" });
    return attempt(async () => {
      try {
        set({ ending: await complete() });
        // The page under the sheet stays: its list ticks the step.
        void learner.refresh();
      } catch (error) {
        // The languages never reached the server: ask for them again rather than finish without them.
        if (!(isApiError(error) && error.code === "languages_missing")) throw error;
        set({ step: "languages" });
      }
    });
  }

  function afterWords(): void {
    if (!steps().includes("run")) return void finish();
    run.reset();
    set({ step: "run" });
  }

  const isOn = (step: WelcomeStep) => get().step === step;
  const unfollow = [
    onTurn(words, words.feedOver, () => {
      if (isOn("feed")) set({ step: "snake" });
    }),
    onTurn(words, words.lastSpelled, () => {
      if (isOn("snake") && !steps().includes("run")) completeAhead();
    }),
    onTurn(words, words.snakeOver, () => {
      if (isOn("snake")) afterWords();
    }),
    onTurn(run, run.lastMet, () => {
      if (isOn("run")) completeAhead();
    }),
    // A phone that cannot draw it loses a game, not the way in.
    onTurn(
      run,
      () => run.get().phase === "over" || run.get().phase === "failed",
      () => {
        if (isOn("run")) void finish();
      },
    ),
  ];

  async function findInviter(): Promise<void> {
    const token = inviteTokenIn(target);
    // A dead link or no answer: the usual steps.
    const answer = token ? await api.openFriendInvite(token).catch(() => null) : null;
    if (!answer || answer.status === "expired") return;
    const { inviter, word } = answer;
    set({ inviter: { name: inviter.nickname, word: word !== null, wordLang: word?.sourceLang ?? null } });
  }

  return {
    get,
    subscribe,
    words,
    run,
    soundOn: () => sounds.get().voice,
    turnSound: (on) => sounds.set({ voice: on }),
    learnable,
    steps,
    levelLang,
    next() {
      if (target !== HOME) return target;
      // To more of what was just played: the empty translator told a newcomer nothing (owner, 2026-12-26).
      const open = games({ english: learnsEnglish(), access: access.of });
      return open.length > 0 ? "/learn/games/" : HOME;
    },
    async start() {
      set({ learning: saved()?.learningLangs ?? [] });
      const status = await api.onboarding().catch(() => null);
      if (status && !status.onboarded) await findInviter();
      if (status && status.step < 2 && !status.onboarded) {
        const native = guessNative(texts.allOfDevice(), saved()?.languages.map(({ code }) => code) ?? []);
        set({ native, learning: get().learning.filter((lang) => lang !== native) });
        if (native) await saveNative(native);
        else void api.onboardingStep("native").catch(() => undefined);
      } else {
        set({ native: saved()?.nativeLang });
      }
      suggestWordLang();
      // Onboarded at step 2: a friend's link brought them in, and the rest of the steps is still ahead.
      if (status?.onboarded && status.step !== 2) void finish();
      else if (!get().inviter && status && resumeStep(status.step, get().learning) === "feed") void openGames(false);
      set({ starting: false });
    },
    pickNative(code) {
      set({ native: code, learning: get().learning.filter((lang) => lang !== code) });
      suggestWordLang();
      void saveNative(code);
    },
    toggle(code) {
      const { learning } = get();
      if (learning.includes(code)) set({ tooMany: false, learning: learning.filter((lang) => lang !== code) });
      else if (learning.length >= MAX_LEARNING_LANGS) set({ tooMany: true });
      else set({ tooMany: false, learning: [...learning, code] });
    },
    saveLanguages: () =>
      attempt(async () => {
        const { native, learning } = get();
        if (!native || learning.length === 0) return;
        await nativeSaved;
        await settings.save({ ...nativePatch(native), learningLangs: [...learning] });
        // The level and the games wait in the first steps on the start page.
        if (get().inviter) {
          await api.completeOnboarding(true);
          return pages.go(target);
        }
        set({ levelIndex: 0, step: "level" });
      }),
    pickLevel(level) {
      const { learning, levelIndex, levels } = get();
      set({ levels: { ...levels, [levelLang()]: level } });
      if (levelIndex < learning.length - 1) set({ levelIndex: levelIndex + 1 });
      else void openGames(true);
    },
    retryDeal: () => openGames(true),
    back() {
      deals += 1;
      const { learning, levelIndex, step } = get();
      if (step === "level" && levelIndex > 0) set({ levelIndex: levelIndex - 1 });
      else if (step === "level") set({ step: "languages" });
      else set({ levelIndex: Math.max(0, learning.length - 1), step: "level" });
    },
    skip() {
      const { dealing, step } = get();
      if (step === "feed" && words.get().snake && !dealing) set({ step: "snake" });
      else if (step === "run") void finish();
      else {
        deals += 1;
        afterWords();
      }
    },
    finish,
    async buy() {
      const { ending } = get();
      if (!ending?.offer) return;
      set({ busy: true, buyFailed: false });
      try {
        pages.go((await api.checkout(ending.offer.plan, true)).url);
      } catch (error) {
        if (isOfferEnded(error)) set({ offerEnded: true, ending: { ...ending, offer: null } });
        else set({ buyFailed: true });
        set({ busy: false });
      }
    },
    stop() {
      for (const leave of unfollow) leave();
      words.stop();
      run.stop();
    },
  };
}
