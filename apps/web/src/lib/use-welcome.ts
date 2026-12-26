import { computed, ref, watch } from "vue";
import { ApiError, api } from "./api";
import { browserZone } from "./browser-zone";
import { inviteTokenIn } from "./invite-link";
import { games } from "./learn-modes";
import { MAX_LEARNING_LANGS } from "./learning-langs";
import { refreshMe } from "./me-store";
import { featureAccess } from "./paid-features";
import { HOME, returnPath } from "./return-path";
import { saveSettings, settings } from "./settings-store";
import type { GoalLevel, WelcomeEnding } from "./types";
import { useFirstRun } from "./use-first-run";
import { useFirstWords } from "./use-first-words";
import { isOfferEnded } from "./welcome-offer";
import { guessNative, languageOfWord, resumeStep, type WelcomeStep, welcomeSteps } from "./welcome-steps";

interface WelcomePage {
  /** The query of the address: where the learner was going before these steps. */
  search: string;
  deviceLangs: readonly string[];
  leave: (url: string) => void;
}

/** The first visit: languages, level, short games, then what was met in them and an offer for the first day. */
export function useWelcome({ search, deviceLangs, leave }: WelcomePage) {
  const step = ref<WelcomeStep>("languages");
  const starting = ref(true);
  const native = ref<string>();
  const learning = ref<string[]>([]);
  const levels = ref<Record<string, GoalLevel>>({});
  const levelIndex = ref(0);
  const tooMany = ref(false);
  const busy = ref(false);
  const failed = ref(false);
  const dealFailed = ref(false);
  const dealing = ref(false);
  const ending = ref<WelcomeEnding | null>(null);
  const offerEnded = ref(false);
  const buyFailed = ref(false);
  /** Who sent the link that waits after these steps, and the language of its word. */
  const inviter = ref<{ name: string; word: boolean; wordLang: string | null } | null>(null);
  /** Silent until asked (owner, 2026-12-26). Its own switch: what is chosen here says nothing about the games outside. */
  const soundOn = ref(false);
  const words = useFirstWords(soundOn);
  const run = useFirstRun(soundOn, () => levels.value.en ?? settings.value?.levels?.en);

  const learnable = computed(() => settings.value?.languages.filter(({ code }) => code !== native.value) ?? []);
  const steps = computed(() => welcomeSteps(learning.value.includes("en") && featureAccess("run") !== "off"));
  const levelLang = computed(() => learning.value[levelIndex.value] ?? "");
  const target = returnPath(search);
  // To more of what was just played: the empty translator told a newcomer nothing (owner, 2026-12-26).
  const next = computed(() => {
    if (target !== HOME) return target;
    const open = games({ english: learning.value.includes("en"), access: featureAccess });
    return open.length > 0 ? "/learn/games/" : HOME;
  });

  async function attempt(action: () => Promise<void>): Promise<void> {
    busy.value = true;
    failed.value = false;
    try {
      await action();
    } catch {
      failed.value = true;
    } finally {
      busy.value = false;
    }
  }

  // The bot derives the interface language from the native one; the web does the same.
  const nativePatch = (code: string) => ({
    nativeLang: code,
    interfaceLang: settings.value?.interfaceLanguages.includes(code) ? code : (settings.value?.interfaceLang ?? "en"),
    timezone: browserZone() ?? undefined,
  });

  let nativeSaved: Promise<unknown> = Promise.resolve();
  /** Kept at once: it is also the language of the page. "Next" sends it once more, so a failure here costs nothing. */
  function saveNative(code: string): Promise<unknown> {
    nativeSaved = nativeSaved
      .then(() => saveSettings(nativePatch(code)))
      // From here on a reload trusts what is saved, not the language of the device.
      .then(() => api.onboardingStep("languages"))
      .catch(() => undefined);
    return nativeSaved;
  }

  function suggestWordLang(): void {
    if (learning.value.length > 0 || !inviter.value || !native.value) return;
    const codes = learnable.value.map(({ code }) => code);
    const known = languageOfWord(inviter.value.wordLang, native.value, codes);
    if (known) learning.value = [known];
  }

  function pickNative(code: string): void {
    native.value = code;
    learning.value = learning.value.filter((lang) => lang !== code);
    suggestWordLang();
    void saveNative(code);
  }

  function toggle(code: string): void {
    tooMany.value = false;
    if (learning.value.includes(code)) learning.value = learning.value.filter((lang) => lang !== code);
    else if (learning.value.length >= MAX_LEARNING_LANGS) tooMany.value = true;
    else learning.value = [...learning.value, code];
  }

  function saveLanguages(): Promise<void> {
    return attempt(async () => {
      const code = native.value;
      if (!code || learning.value.length === 0) return;
      await nativeSaved;
      await saveSettings({ ...nativePatch(code), learningLangs: learning.value });
      // The level and the games wait in the first steps on the start page.
      if (inviter.value) {
        await api.completeOnboarding(true);
        return leave(target);
      }
      levelIndex.value = 0;
      step.value = "level";
    });
  }

  function pickLevel(level: GoalLevel): void {
    levels.value = { ...levels.value, [levelLang.value]: level };
    if (levelIndex.value < learning.value.length - 1) levelIndex.value += 1;
    else void openGames(true);
  }

  /** A language taken back since its level was picked: the server refuses a level for one not studied. */
  const studiedLevels = () =>
    Object.fromEntries(Object.entries(levels.value).filter(([lang]) => learning.value.includes(lang)));

  // The answer to a deal the learner walked away from must not move them.
  let deals = 0;
  async function openGames(newLevels: boolean): Promise<void> {
    deals += 1;
    const mine = deals;
    step.value = "feed";
    dealing.value = true;
    dealFailed.value = false;
    try {
      // Before the words: they are dealt by the level, and the trial that says them aloud starts with this step.
      if (newLevels) await Promise.all([saveSettings({ levels: studiedLevels() }), api.onboardingStep("demo")]);
      const dealt = await api.firstWords();
      if (mine !== deals) return;
      if (dealt.words) words.deal(dealt.words, dealt.audio);
      else afterWords();
    } catch {
      if (mine === deals) dealFailed.value = true;
    } finally {
      if (mine === deals) dealing.value = false;
    }
  }

  function back(): void {
    deals += 1;
    if (step.value === "level" && levelIndex.value > 0) levelIndex.value -= 1;
    else if (step.value === "level") step.value = "languages";
    else {
      levelIndex.value = Math.max(0, learning.value.length - 1);
      step.value = "level";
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

  function finish(): Promise<void> {
    deals += 1;
    step.value = "done";
    return attempt(async () => {
      try {
        ending.value = await complete();
        // The page under the sheet stays: its list ticks the step.
        void refreshMe();
      } catch (error) {
        // The languages never reached the server: ask for them again rather than finish without them.
        if (!(error instanceof ApiError && error.code === "languages_missing")) throw error;
        step.value = "languages";
      }
    });
  }

  function afterWords(): void {
    if (!steps.value.includes("run")) return void finish();
    run.reset();
    step.value = "run";
  }

  function skip(): void {
    if (step.value === "feed" && words.snake.value && !dealing.value) step.value = "snake";
    else if (step.value === "run") void finish();
    else {
      deals += 1;
      afterWords();
    }
  }

  watch(words.feedOver, (over) => {
    if (over && step.value === "feed") step.value = "snake";
  });
  watch(
    () => words.snake.value !== null && words.snake.value.board === null && step.value === "snake",
    (last) => {
      if (last && !steps.value.includes("run")) void complete().catch(() => undefined);
    },
  );
  watch(words.snakeOver, (over) => {
    if (over && step.value === "snake") afterWords();
  });
  watch(run.lastMet, (last) => {
    if (last && step.value === "run") void complete().catch(() => undefined);
  });
  watch(run.phase, (phase) => {
    // A phone that cannot draw it loses a game, not the way in.
    if ((phase === "over" || phase === "failed") && step.value === "run") void finish();
  });

  async function buy(): Promise<void> {
    const offer = ending.value?.offer;
    if (!offer) return;
    busy.value = true;
    buyFailed.value = false;
    try {
      leave((await api.checkout(offer.plan, true)).url);
    } catch (error) {
      if (isOfferEnded(error)) {
        offerEnded.value = true;
        ending.value = ending.value && { ...ending.value, offer: null };
      } else buyFailed.value = true;
      busy.value = false;
    }
  }

  async function findInviter(): Promise<void> {
    const token = inviteTokenIn(target);
    // A dead link or no answer: the usual steps.
    const answer = token ? await api.openFriendInvite(token).catch(() => null) : null;
    if (!answer || answer.status === "expired") return;
    inviter.value = {
      name: answer.inviter.nickname,
      word: answer.word !== null,
      wordLang: answer.word?.sourceLang ?? null,
    };
  }

  async function start(): Promise<void> {
    learning.value = settings.value?.learningLangs ?? [];
    const status = await api.onboarding().catch(() => null);
    if (status && !status.onboarded) await findInviter();
    if (status && status.step < 2 && !status.onboarded) {
      native.value = guessNative(deviceLangs, settings.value?.languages.map(({ code }) => code) ?? []);
      learning.value = learning.value.filter((lang) => lang !== native.value);
      if (native.value) await saveNative(native.value);
      else void api.onboardingStep("native").catch(() => undefined);
    } else {
      native.value = settings.value?.nativeLang;
    }
    suggestWordLang();
    // Onboarded at step 2: a friend's link brought them in, and the rest of the steps is still ahead.
    if (status?.onboarded && status.step !== 2) void finish();
    else if (!inviter.value && status && resumeStep(status.step, learning.value) === "feed") void openGames(false);
    starting.value = false;
  }

  return {
    back,
    busy,
    buy,
    buyFailed,
    dealFailed,
    dealing,
    ending,
    failed,
    finish,
    inviter,
    learnable,
    learning,
    levelLang,
    levels,
    native,
    next,
    offerEnded,
    pickLevel,
    pickNative,
    retryDeal: () => openGames(true),
    run,
    saveLanguages,
    skip,
    soundOn,
    start,
    starting,
    step,
    steps,
    toggle,
    tooMany,
    words,
  };
}
