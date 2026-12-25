<template>
  <section>
    <h1 class="page-title">{{ t("web.welcome.title") }}</h1>

    <!-- Brought by a friend: one or two questions, then what the friend sent. -->
    <p v-if="inviter" class="mt-4 break-words text-base">{{ t(inviter.word ? "web.friends.wordFrom" : "web.friends.from", { name: inviter.name }) }}</p>
    <StepProgress v-else class="mt-4" :current="current" :total="WELCOME_STEP_COUNT" />

    <p v-if="failed" role="alert" class="mt-4 rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>

    <div v-if="starting || !settings" class="card mt-6"><MonsterLoader compact :label="t('web.common.loading')" /></div>

    <div v-else-if="step === 'native'" class="card mt-6" role="group" :aria-labelledby="HEADING_ID">
      <h2 :id="HEADING_ID" ref="heading" tabindex="-1" class="text-xl font-bold outline-none">{{ t("web.welcome.native") }}</h2>
      <ul class="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <li v-for="language in settings.languages" :key="language.code">
          <button
            type="button"
            :class="choiceClass(language.code === settings.nativeLang)"
            :aria-pressed="language.code === settings.nativeLang"
            :disabled="busy"
            @click="chooseNative(language.code)"
          >
            <ChoiceFlag :code="language.code" :selected="language.code === settings.nativeLang" />
            <span class="min-w-0 flex-1 truncate">{{ language.name }}</span>
          </button>
        </li>
      </ul>
    </div>

    <div v-else-if="step === 'languages'" class="card mt-6" role="group" :aria-labelledby="HEADING_ID">
      <h2 :id="HEADING_ID" ref="heading" tabindex="-1" class="text-xl font-bold outline-none">{{ t("web.welcome.learning") }}</h2>
      <ul class="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <li v-for="language in learnable" :key="language.code">
          <button
            type="button"
            :class="choiceClass(learning.includes(language.code))"
            :aria-pressed="learning.includes(language.code)"
            @click="toggle(language.code)"
          >
            <ChoiceFlag :code="language.code" :selected="learning.includes(language.code)" />
            <span class="min-w-0 flex-1 truncate">{{ language.name }}</span>
          </button>
        </li>
      </ul>
      <p v-if="tooMany" role="alert" class="mt-3 text-sm text-danger">{{ t("web.translate.maxLanguages", { max: MAX_LEARNING_LANGS }) }}</p>
      <div class="page-action mt-6 flex items-center justify-between gap-3">
        <button type="button" class="btn-secondary" :disabled="busy" @click="step = 'native'">{{ t("web.welcome.back") }}</button>
        <button type="button" class="btn-primary" :disabled="busy || learning.length === 0" @click="saveLearning">
          {{ t("web.welcome.next") }}
        </button>
      </div>
    </div>

    <div v-else-if="step === 'levels'" class="card mt-6" role="group" :aria-labelledby="HEADING_ID">
      <h2 :id="HEADING_ID" ref="heading" tabindex="-1" class="text-xl font-bold outline-none">{{ t("web.level.question") }}</h2>
      <GoalLevels v-model:saving="busy" class="mt-3" />
      <div class="page-action mt-6 flex items-center justify-between gap-3">
        <button type="button" class="btn-secondary" :disabled="busy" @click="step = 'languages'">{{ t("web.welcome.back") }}</button>
        <button type="button" class="btn-primary" :disabled="busy" @click="openDemo">{{ t("web.welcome.next") }}</button>
      </div>
    </div>

    <div v-else-if="step === 'demo'" class="card mt-6" role="group" :aria-labelledby="HEADING_ID">
      <h2 :id="HEADING_ID" ref="heading" tabindex="-1" class="text-xl font-bold outline-none">{{ t("web.welcome.demo") }}</h2>
      <ul class="mt-4 flex flex-wrap gap-2">
        <li v-for="item in hookWords" :key="item.word">
          <button
            type="button"
            :class="item === tried ? 'btn-primary' : 'btn-secondary'"
            :aria-pressed="item === tried"
            :disabled="busy"
            @click="tryWord(item)"
          >
            <LangFlag :code="item.lang" />{{ item.word }}
          </button>
        </li>
      </ul>
      <div v-if="tried" class="mt-4 min-h-28 rounded-2xl bg-surface-muted p-4" aria-live="polite">
        <MonsterLoader v-if="busy" inline :label="t('web.translate.loading')" />
        <template v-else-if="demo">
          <WordHeadline :text="demo.original" :emoji="demo.emoji" size="lg" />
          <TranslationLines class="mt-2" :lines="demo.translations" size="xl" />
        </template>
      </div>
      <div class="page-action mt-6 flex items-center justify-between gap-3">
        <button type="button" class="btn-secondary" :disabled="busy" @click="step = 'levels'">{{ t("web.welcome.back") }}</button>
        <button type="button" :class="demo ? 'btn-primary' : 'btn-secondary'" :disabled="busy" @click="finish">
          {{ t("web.welcome.finish") }}
        </button>
      </div>
    </div>

    <div v-else class="card mt-6">
      <p ref="heading" tabindex="-1" class="outline-none">{{ t("web.welcome.done") }}</p>
      <p v-if="trial" class="mt-4 flex items-start gap-3 rounded-2xl bg-primary-soft px-4 py-3 text-sm text-primary-soft-fg">
        <Gift class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <span>{{ t("web.welcome.trial", trial) }}</span>
      </p>
      <div class="page-action mt-6 flex justify-end">
        <a :href="next" class="btn-primary">{{ t(next === "/translate/" ? "web.welcome.start" : "web.welcome.next") }}</a>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { Gift } from "lucide-vue-next";
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { ApiError, api } from "../lib/api";
import { t } from "../lib/i18n";
import { MAX_LEARNING_LANGS } from "../lib/learning-langs";
import { inviteTokenIn } from "../lib/invite-link";
import { returnPath } from "../lib/return-path";
import { browserZone } from "../lib/browser-zone";
import { saveSettings, settings } from "../lib/settings-store";
import type { DemoCard } from "../lib/types";
import { type DemoWord, demoWords, findDemoCard, languageOfWord, resumeStep, stepNumber, WELCOME_STEP_COUNT, type WelcomeStep } from "../lib/welcome-steps";
import ChoiceFlag from "./ChoiceFlag.vue";
import GoalLevels from "./GoalLevels.vue";
import LangFlag from "./LangFlag.vue";
import MonsterLoader from "./MonsterLoader.vue";
import StepProgress from "./StepProgress.vue";
import TranslationLines from "./word/TranslationLines.vue";
import WordHeadline from "./word/WordHeadline.vue";

const HEADING_ID = "welcome-step-heading";

const step = ref<WelcomeStep>("native");
const starting = ref(true);
const learning = ref<string[]>([]);
const tooMany = ref(false);
const busy = ref(false);
const failed = ref(false);
const hookWords = ref<DemoWord[]>([]);
const demoCards = ref<DemoCard[]>([]);
const tried = ref<DemoWord | null>(null);
const demo = computed(() => findDemoCard(demoCards.value, tried.value));
const trial = ref<{ days: number; words: number; extraDays: number } | null>(null);
const heading = ref<HTMLElement | null>(null);

const next = returnPath(window.location.search);
/** Who sent the link that waits after these steps, and the language of its word. */
const inviter = ref<{ name: string; word: boolean; wordLang: string | null } | null>(null);
const current = computed(() => stepNumber(step.value));
const learnable = computed(() => settings.value?.languages.filter((l) => l.code !== settings.value?.nativeLang) ?? []);

const choiceClass = (selected: boolean): (string | false)[] => [
  "choice min-h-12 w-full gap-2.5 pl-3 pr-2 text-base font-medium disabled:cursor-not-allowed disabled:opacity-60",
  selected && "choice-on",
];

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
    await saveSettings({ nativeLang: code, interfaceLang: interfaceFor(code), timezone: browserZone() ?? undefined });
    learning.value = (settings.value?.learningLangs ?? []).filter((l) => l !== code);
    if (inviter.value) {
      const known = languageOfWord(inviter.value.wordLang, code, learnable.value.map((l) => l.code));
      if (learning.value.length === 0 && known) learning.value = [known];
      if (learning.value.length > 0) return finishQuickly();
    }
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

async function loadDemo(): Promise<void> {
  const status = await api.onboarding();
  hookWords.value = demoWords(status.hookWords);
  demoCards.value = status.demoCards;
  tried.value = null;
  step.value = "demo";
}

/** The level, the demo and other languages wait in the first steps on the start page. */
async function finishQuickly(): Promise<void> {
  await saveSettings({ learningLangs: learning.value });
  await api.completeOnboarding(true);
  window.location.replace(next);
}

function saveLearning(): void {
  void run(async () => {
    if (inviter.value) return finishQuickly();
    await saveSettings({ learningLangs: learning.value });
    step.value = "levels";
  });
}

function openDemo(): void {
  void run(async () => {
    await api.onboardingStep("demo");
    await loadDemo();
  });
}

function tryWord(item: DemoWord): void {
  tried.value = item;
  failed.value = false;
  if (demo.value) return;
  // Only a word with no prepared card waits for the AI, and only once.
  void run(async () => {
    const { emoji, translations } = await api.translate(item.word, { lazyDetails: true });
    demoCards.value.push({ sourceLang: item.lang, original: item.word, emoji, translations });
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

// A new step replaces the whole card: moving focus to its question tells a screen reader what changed.
watch(step, async () => {
  await nextTick();
  heading.value?.focus();
});

async function findInviter(): Promise<void> {
  const token = inviteTokenIn(next);
  // A dead link or no answer: the usual steps.
  const answer = token ? await api.openFriendInvite(token).catch(() => null) : null;
  if (!answer || answer.status === "expired") return;
  inviter.value = { name: answer.inviter.nickname, word: answer.word !== null, wordLang: answer.word?.sourceLang ?? null };
}

onMounted(async () => {
  learning.value = settings.value?.learningLangs ?? [];
  const status = await api.onboarding().catch(() => null);
  if (status && !status.onboarded) await findInviter();
  // Onboarded at step 2: a friend's link brought them in, and the rest of the steps is still ahead.
  const resumed = inviter.value ? "native" : status && (!status.onboarded || status.step === 2) ? resumeStep(status.step, learning.value) : "native";
  // Announcing "native" unconditionally rewound a learner's saved step on every reload.
  if (resumed === "native") void api.onboardingStep("native").catch(() => undefined);
  if (resumed === "demo" && status) {
    hookWords.value = demoWords(status.hookWords);
    demoCards.value = status.demoCards;
  }
  step.value = resumed;
  starting.value = false;
});
</script>
