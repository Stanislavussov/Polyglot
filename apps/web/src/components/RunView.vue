<template>
  <section class="space-y-4">
    <BackLink href="/learn/games/" :label="t('web.learn.hub.group.play')" />
    <h1 class="page-title">{{ t("web.run.title") }}</h1>

    <div v-if="!english" class="card space-y-4">
      <p class="text-base">{{ t("web.run.onlyEnglish") }}</p>
      <a href="/settings/" class="btn-primary w-full sm:w-auto">{{ t("web.nav.settings") }}</a>
    </div>

    <RunStage
      v-else-if="phase === 'running' && sound"
      :key="game"
      :phrases="phrases"
      :languages="languages"
      :hint-lang="hintLang"
      :sound="sound"
      :sound-on="saved.sound"
      :pace="pace"
      @started="started"
      @leave="leave"
      @end="end"
      @failed="fail"
      @train-tip="usedTrainTip"
      @met="remember"
      @sound="turnSound"
    />

    <div v-else class="card space-y-5">
      <template v-if="phase === 'done' && result">
        <div class="flex items-center gap-4">
          <MonsterFigure class="h-24 shrink-0" :monster="ownMonster" :face="result.won ? 'happy' : 'smile'" />
          <div class="min-w-0 space-y-1">
            <h2 ref="doneTitle" tabindex="-1" class="text-2xl font-semibold outline-none">{{ t(result.won ? "web.run.won" : "web.run.over") }}</h2>
            <p v-if="saved.best[saved.level]" class="text-base font-semibold">{{ record ? t("web.run.record") : t("web.run.best", { count: saved.best[saved.level] ?? 0 }) }}</p>
          </div>
        </div>
        <p class="text-base text-ink-muted">{{ t("web.run.result", { right: result.right, total: result.gates, streak: result.best, coins: result.coins }) }}</p>
        <button type="button" class="btn-primary max-sm:w-full" :disabled="topics.length === 0" @click="begin">{{ t("web.run.again") }}</button>
        <div v-if="result.missed.length > 0" class="space-y-2">
          <h3 class="text-xl font-semibold">{{ t("web.run.missed") }}</h3>
          <ul class="divide-y divide-line">
            <li v-for="phrase in result.missed" :key="phrase.id" class="flex items-center gap-3 py-3">
              <div class="min-w-0 flex-1">
                <p lang="en" class="break-words text-base font-semibold">{{ fullPhrase(phrase) }}</p>
                <p v-if="phrase.hints[hintLang]" :lang="hintLang" class="break-words text-sm text-ink-muted">{{ phrase.hints[hintLang] }}</p>
              </div>
              <button type="button" class="btn-icon" :aria-label="t('web.audio.listenLabel', { text: fullPhrase(phrase) })" :title="t('web.audio.listen')" @click="listen(phrase.id)"><Volume2 class="size-4" aria-hidden="true" /></button>
            </li>
          </ul>
        </div>
      </template>
      <template v-else>
        <div class="flex items-center gap-4">
          <MonsterFigure class="h-20 shrink-0" :monster="ownMonster" face="smile" />
          <p class="min-w-0 text-base">{{ t("web.run.intro") }}</p>
        </div>
        <p class="text-base text-ink-muted">{{ t("web.run.controls") }}</p>
      </template>

      <div class="space-y-2">
        <p class="text-base font-medium">{{ t("web.run.topics") }}</p>
        <AppChecks
          :label="t('web.run.topics')"
          :model-value="topics"
          :options="topicOptions"
          :all-label="t('web.run.topics.all')"
          :none-label="t('web.run.topics.none')"
          @update:model-value="pickTopics"
        />
      </div>
      <div role="group" aria-labelledby="run-level" class="space-y-2">
        <p id="run-level" class="text-base font-medium">{{ t("web.run.level") }}</p>
        <div class="flex flex-wrap gap-2">
          <ToggleChip v-for="level in RUN_LEVELS" :key="level" :pressed="saved.level === level" @click="change({ level })">{{ level }}</ToggleChip>
        </div>
      </div>
      <div>
        <label class="flex min-h-11 cursor-pointer items-center justify-between gap-4">
          <span class="min-w-0 text-base">{{ t("web.feed.calm") }}</span>
          <input type="checkbox" role="switch" class="switch" :checked="calm" @change="change({ calm: checked($event) })" />
        </label>
        <label class="flex min-h-11 cursor-pointer items-center justify-between gap-4">
          <span class="min-w-0 text-base">{{ t("web.run.sound") }}</span>
          <input type="checkbox" role="switch" class="switch" :checked="saved.sound" @change="turnSound(checked($event))" />
        </label>
        <label v-if="saved.sound" class="flex min-h-11 cursor-pointer items-center justify-between gap-4">
          <span class="min-w-0 text-base">{{ t("web.run.voice") }}</span>
          <input type="checkbox" role="switch" class="switch" :checked="saved.voice" @change="change({ voice: checked($event) })" />
        </label>
      </div>
      <p v-if="phase === 'failed'" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.run.failed") }}</p>
      <div class="flex flex-wrap gap-2">
        <button v-if="phase !== 'done'" ref="play" type="button" class="btn-primary max-sm:w-full" :disabled="topics.length === 0" @click="begin">{{ t("web.run.start") }}</button>
        <a href="/monster/" class="btn-secondary max-sm:w-full">{{ t("web.monster.title") }}</a>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { Volume2 } from "lucide-vue-next";
import { computed, nextTick, onBeforeUnmount, ref, shallowRef } from "vue";
import { lang, t } from "../lib/i18n";
import { loadPart } from "../lib/load-part";
import { ownMonster } from "../lib/own-monster";
import type { RunResult } from "../lib/phrase-run/engine";
import { fullPhrase, phrasesFor, RUN_LEVELS, RUN_TOPICS, type RunPhrase, type RunTopic } from "../lib/phrase-run/phrases";
import { RunSound } from "../lib/phrase-run/sound";
import { loadRun, type RunSettings, saveRun } from "../lib/phrase-run/store";
import { practiceStep } from "../lib/practice-log";
import { settings } from "../lib/settings-store";
import AppChecks from "./AppChecks.vue";
import BackLink from "./BackLink.vue";
import MonsterFigure from "./MonsterFigure.vue";
import RunStage from "./RunStage.vue";
import ToggleChip from "./ToggleChip.vue";

/** Two views of nature follow each city, so this many places on is the next city. */
const PLACES_PER_RUN = 4;

const languages = computed(() => settings.value?.learningLangs ?? []);
const english = computed(() => languages.value.includes("en"));
const hintLang = computed(() => settings.value?.nativeLang ?? lang.value);

const saved = shallowRef(loadRun());
const calm = computed(() => saved.value.calm ?? window.matchMedia("(prefers-reduced-motion: reduce)").matches);
const checked = (event: Event): boolean => (event.target as HTMLInputElement).checked;
function change(patch: Partial<RunSettings>): void {
  saved.value = { ...saved.value, ...patch };
  saveRun(saved.value);
}

/** Shown under each topic: a name such as "collocations" says little to many learners. */
const TOPIC_EXAMPLES: Readonly<Record<RunTopic, string>> = {
  sentence: "take an umbrella",
  phrasal: "give up, look after",
  irregular: "go, went, gone",
  collocation: "make a decision",
  preposition: "good at, depend on",
  idiom: "a piece of cake",
  confusing: "lend, borrow",
  grammar: "if I had time",
};
const topicOptions = computed(() =>
  RUN_TOPICS.map((value) => ({ value, label: t(`web.run.topic.${value}`), example: TOPIC_EXAMPLES[value], exampleLang: "en" })),
);
const topics = computed(() => RUN_TOPICS.filter((topic) => !saved.value.skipped.includes(topic)));
const pickTopics = (picked: readonly RunTopic[]): void =>
  change({ skipped: RUN_TOPICS.filter((topic) => !picked.includes(topic)) });

const phase = ref<"intro" | "running" | "done" | "failed">("intro");
const game = ref(0);
const phrases = shallowRef<readonly RunPhrase[]>([]);
const sound = shallowRef<RunSound | null>(null);
const pace = shallowRef({ calm: false, teach: false, trainTips: 0, start: 0, met: [] as readonly string[] });
const result = shallowRef<RunResult | null>(null);
const record = ref(false);
const play = ref<HTMLElement | null>(null);
const doneTitle = ref<HTMLElement | null>(null);

async function begin(): Promise<void> {
  sound.value?.close();
  // Before the first wait: a phone lets sound out only from inside the tap.
  sound.value = new RunSound(saved.value.voice, saved.value.sound);
  const { level, taught, trainTips, runs, met } = saved.value;
  try {
    const all = (await loadPart("run-phrases", () => import("../lib/phrase-run/phrases.json")))
      .default as unknown as readonly RunPhrase[];
    phrases.value = phrasesFor(all, level, topics.value);
  } catch {
    fail();
    return;
  }
  pace.value = { calm: calm.value, teach: !taught, trainTips, start: runs * PLACES_PER_RUN, met };
  game.value += 1;
  phase.value = "running";
}

/** Counted only now: a run that never opened must not use up the lessons of the first one. */
function started(): void {
  change({ taught: true, runs: saved.value.runs + 1 });
  practiceStep("run", "started");
}

function turnSound(on: boolean): void {
  change({ sound: on });
  sound.value?.turn(on);
}

function usedTrainTip(): void {
  change({ trainTips: Math.max(0, saved.value.trainTips - 1) });
}

/** At once, not at the end: a run left halfway counts too. */
function remember(phraseId: string): void {
  change({ met: [...saved.value.met.filter((id) => id !== phraseId), phraseId] });
}

async function end(outcome: RunResult): Promise<void> {
  const { level, best } = saved.value;
  record.value = outcome.right > (best[level] ?? 0);
  if (record.value) change({ best: { ...best, [level]: outcome.right } });
  result.value = outcome;
  phase.value = "done";
  practiceStep("run", "finished");
  await nextTick();
  doneTitle.value?.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}

function fail(): void {
  sound.value?.hush();
  phase.value = "failed";
}

async function leave(): Promise<void> {
  sound.value?.hush();
  phase.value = "intro";
  await nextTick();
  play.value?.focus({ preventScroll: true });
}

const listen = (phraseId: string): void => sound.value?.sayNow(phraseId);
onBeforeUnmount(() => sound.value?.close());
</script>
