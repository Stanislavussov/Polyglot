<template>
  <section class="max-w-xl">
    <h1 class="page-title">{{ t("web.welcome.title") }}</h1>
    <div v-if="failed" role="alert" class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
      <span>{{ t("web.common.error") }}</span>
      <button v-if="!settings || step === null" type="button" class="btn-secondary" @click="reload">{{ t("web.common.retry") }}</button>
    </div>
    <div v-if="!failed && (!settings || step === null)" class="card mt-6"><MonsterLoader :label="t('web.common.loading')" /></div>

    <div v-if="step === 'native' && settings" class="card mt-6 space-y-4">
      <p class="font-medium">{{ t("web.welcome.native") }}</p>
      <div class="flex flex-wrap gap-2">
        <button
          v-for="language in settings.languages"
          :key="language.code"
          type="button"
          class="btn-secondary"
          :disabled="busy"
          @click="chooseNative(language.code)"
        >
          <LangFlag :code="language.code" />{{ language.name }}
        </button>
      </div>
    </div>

    <div v-else-if="step === 'languages' && settings" class="card mt-6 space-y-4">
      <p class="font-medium">{{ t("web.welcome.learning") }}</p>
      <div class="flex flex-wrap gap-2">
        <button
          v-for="language in settings.languages.filter((l) => l.code !== settings?.nativeLang)"
          :key="language.code"
          type="button"
          :aria-pressed="learning.includes(language.code)"
          :class="learning.includes(language.code) ? 'btn-primary' : 'btn-secondary'"
          @click="toggle(language.code)"
        >
          <LangFlag :code="language.code" />{{ language.name }}
        </button>
      </div>
      <p v-if="tooMany" role="alert" class="text-sm text-danger">{{ t("web.translate.maxLanguages", { max: MAX_LEARNING_LANGS }) }}</p>
      <button type="button" class="btn-primary" :disabled="busy || learning.length === 0" @click="saveLearning">
        {{ t("web.welcome.next") }}
      </button>
    </div>

    <div v-else-if="step === 'demo'" class="card mt-6 space-y-4">
      <p class="font-medium">{{ t("web.welcome.demo") }}</p>
      <div class="flex flex-wrap gap-2">
        <button v-for="word in hookWords" :key="word" type="button" class="btn-secondary" :disabled="busy" @click="tryWord(word)">
          {{ word }}
        </button>
      </div>
      <p v-if="busy" class="text-sm text-ink-muted" role="status">{{ t("web.translate.loading") }}</p>
      <div v-if="demo" class="space-y-2 border-t border-line pt-4" aria-live="polite">
        <p class="text-xl font-bold">{{ demo.original }}</p>
        <p v-for="translation in demo.translations" :key="translation.lang" class="text-sm">
          <LangFlag :code="translation.lang" /> {{ translation.text }}
        </p>
      </div>
      <button type="button" :class="demo ? 'btn-primary' : 'btn-secondary'" :disabled="busy" @click="finish">
        {{ t("web.welcome.finish") }}
      </button>
    </div>

    <div v-else-if="step === 'done'" class="card mt-6 space-y-4">
      <p>{{ t("web.welcome.done") }}</p>
      <p v-if="trial" class="rounded-xl bg-primary-soft px-4 py-3 text-sm text-primary-soft-fg">{{ t("web.welcome.trial", trial) }}</p>
      <a href="/translate/" class="btn-primary">{{ t("web.welcome.start") }}</a>
    </div>
  </section>
</template>

<script setup lang="ts">
import { MAX_LEARNING_LANGS } from "../lib/learning-langs";
import LangFlag from "./LangFlag.vue";
import MonsterLoader from "./MonsterLoader.vue";
import { onMounted, ref } from "vue";
import { ApiError, api } from "../lib/api";
import { setLang, t } from "../lib/i18n";
import { saveSettings, settings } from "../lib/settings-store";
import type { TranslateResult } from "../lib/types";

type Step = "native" | "languages" | "demo" | "done";
// The bot's `users.onboarding_step` numbers, as the API reports them.
const SAVED_STEP: Record<number, Step> = { 2: "languages", 3: "demo" };

// Null until the server says where the learner left off.
const step = ref<Step | null>(null);
const learning = ref<string[]>([]);
const tooMany = ref(false);
const busy = ref(false);
const failed = ref(false);
const hookWords = ref<string[]>([]);
const demo = ref<TranslateResult | null>(null);
const trial = ref<{ days: number; words: number; extraDays: number } | null>(null);

const interfaceFor = (code: string): string =>
  settings.value?.interfaceLanguages.includes(code) ? code : (settings.value?.interfaceLang ?? "en");

async function run(action: () => Promise<void>): Promise<void> {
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

function chooseNative(code: string): void {
  // The bot derives the interface language from the native one; the web does the same.
  void run(async () => {
    await saveSettings({ nativeLang: code, interfaceLang: interfaceFor(code) });
    learning.value = (settings.value?.learningLangs ?? []).filter((l) => l !== code);
    await api.onboardingStep("languages");
    step.value = "languages";
  });
}

function toggle(code: string): void {
  tooMany.value = false;
  if (learning.value.includes(code)) learning.value = learning.value.filter((l) => l !== code);
  else if (learning.value.length >= MAX_LEARNING_LANGS) tooMany.value = true;
  else learning.value = [...learning.value, code];
}

function saveLearning(): void {
  void run(async () => {
    await saveSettings({ learningLangs: learning.value });
    await api.onboardingStep("demo");
    await loadHookWords();
    step.value = "demo";
  });
}

function tryWord(word: string): void {
  void run(async () => {
    demo.value = await api.translate(word);
  });
}

function finish(): void {
  void run(async () => {
    try {
      trial.value = (await api.completeOnboarding()).trial;
      step.value = "done";
    } catch (error) {
      // The languages never reached the server: ask for them again rather than finish without them.
      if (!(error instanceof ApiError && error.code === "languages_missing")) throw error;
      step.value = settings.value?.nativeLang ? "languages" : "native";
    }
  });
}

function reload(): void {
  window.location.reload();
}

async function loadHookWords(): Promise<void> {
  hookWords.value = Object.values((await api.onboarding()).hookWords).flat();
}

// Resumes where the learner left off: reopening the page used to restart from the first question.
onMounted(async () => {
  // The shell renders even when settings failed to load (a busy or lost network); without them there is nothing to pick.
  if (!settings.value) {
    failed.value = true;
    return;
  }
  try {
    const status = await api.onboarding();
    if (status.onboarded) {
      window.location.replace("/translate/");
      return;
    }
    const saved = SAVED_STEP[status.step];
    if (saved === "languages") learning.value = settings.value?.learningLangs ?? [];
    if (saved === "demo") hookWords.value = Object.values(status.hookWords).flat();
    if (!saved) {
      void api.onboardingStep("native").catch(() => undefined);
      // Nothing is chosen yet, so the first question speaks the browser's language rather than English.
      const browser = navigator.language.slice(0, 2);
      if (settings.value?.interfaceLanguages.includes(browser)) await setLang(browser);
    }
    step.value = saved ?? "native";
  } catch {
    failed.value = true;
  }
});
</script>
