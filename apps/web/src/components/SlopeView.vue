<template>
  <section class="space-y-4">
    <BackLink href="/learn/games/" :label="t('web.learn.hub.group.play')" />
    <h1 class="page-title">{{ t("web.slope.title") }}</h1>

    <div v-if="!english" class="card space-y-4">
      <p class="text-base">{{ t("web.run.onlyEnglish") }}</p>
      <a href="/settings/" class="btn-primary w-full sm:w-auto">{{ t("web.nav.settings") }}</a>
    </div>

    <SlopeStage
      v-else-if="phase === 'riding' && sound"
      :key="game"
      :families="families"
      :known="known"
      :calm="calm"
      :hint-lang="hintLang"
      :sound="sound"
      :sound-on="saved.sound"
      @started="practiceStep('slope', 'started')"
      @leave="leave"
      @end="end"
      @failed="fail"
      @sound="turnSound"
    />

    <div v-else class="card space-y-5">
      <template v-if="phase === 'done' && result">
        <div class="flex items-center gap-4">
          <MonsterFigure class="h-24 shrink-0" :monster="ownMonster" face="happy" />
          <div class="min-w-0 space-y-1">
            <h2 ref="doneTitle" tabindex="-1" class="text-2xl font-semibold outline-none">{{ t("web.slope.done") }}</h2>
            <p class="text-base text-ink-muted">{{ t("web.slope.result", { right: result.right, total: result.pairs, streak: result.streak }) }}</p>
          </div>
        </div>
        <div class="page-action">
          <button type="button" class="btn-primary max-sm:w-full" @click="begin">{{ t("web.slope.again") }}</button>
        </div>
        <GamePhrases :key="game" game="slope" :missed="result.missed.map(shown)" :right="right.map(shown)" @listen="sound?.sayNow($event)" />
      </template>
      <template v-else>
        <p class="text-base">{{ t("web.slope.intro") }}</p>
        <p class="text-base text-ink-muted">{{ t("web.slope.controls") }}</p>
      </template>

      <fieldset class="space-y-2">
        <legend class="text-base font-medium">{{ t("web.slope.who") }}</legend>
        <div class="grid gap-2 sm:grid-cols-2">
          <label v-for="topic in TOPICS" :key="topic.kind" class="choice">
            <input type="radio" name="slope-topic" class="size-5 shrink-0" :checked="saved.kind === topic.kind" @change="change({ kind: topic.kind })" />
            <span class="min-w-0">
              <span class="block text-base font-semibold">{{ t(`web.slope.${topic.kind}`) }}</span>
              <span lang="en" class="block text-sm font-semibold">{{ topic.example }}</span>
            </span>
          </label>
        </div>
      </fieldset>
      <div role="group" aria-labelledby="slope-level" class="space-y-2">
        <p id="slope-level" class="text-base font-medium">{{ t("web.run.level") }}</p>
        <div class="flex flex-wrap gap-2">
          <ToggleChip v-for="level in PAIR_LEVELS" :key="level" :pressed="saved.level === level" @click="change({ level })">{{ level }}</ToggleChip>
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
      </div>
      <p v-if="phase === 'failed'" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.slope.failed") }}</p>
      <div v-if="phase !== 'done'" class="page-action">
        <button ref="play" type="button" class="btn-primary max-sm:w-full" @click="begin">{{ t("web.slope.start") }}</button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef } from "vue";
import { lang, t } from "../lib/i18n";
import { dayOf, remember } from "../lib/kids-memory";
import { loadPart } from "../lib/load-part";
import { ownMonster } from "../lib/own-monster";
import { RunSound } from "../lib/phrase-run/sound";
import { practiceStep } from "../lib/practice-log";
import { settings } from "../lib/settings-store";
import type { SlopeResult } from "../lib/slope/game";
import { fullPair, meaningOf, PAIR_LEVELS, type PairKind, type WordPair } from "@polyglot/core/slope-pairs";
import { chooseFamilies, type Family } from "../lib/slope/ride";
import { loadSlope, type SlopeSettings, saveSlope } from "../lib/slope/store";
import type { PlayedPhrase } from "../lib/use-game-phrases";
import BackLink from "./BackLink.vue";
import GamePhrases from "./GamePhrases.vue";
import MonsterFigure from "./MonsterFigure.vue";
import SlopeStage from "./SlopeStage.vue";
import ToggleChip from "./ToggleChip.vue";

const TOPICS: readonly { kind: PairKind; example: string }[] = [
  { kind: "phrasal", example: "give up, wake up, grow up" },
  { kind: "collocation", example: "make a mistake, make friends" },
];

const english = computed(() => settings.value?.learningLangs.includes("en") ?? false);
const hintLang = computed(() => settings.value?.nativeLang ?? lang.value);

const saved = shallowRef(loadSlope());
const calm = computed(() => saved.value.calm ?? window.matchMedia("(prefers-reduced-motion: reduce)").matches);
const checked = (event: Event): boolean => (event.target as HTMLInputElement).checked;
function change(patch: Partial<SlopeSettings>): void {
  saved.value = { ...saved.value, ...patch };
  saveSlope(saved.value);
}

const phase = ref<"intro" | "riding" | "done" | "failed">("intro");
const game = ref(0);
const families = shallowRef<readonly Family[]>([]);
const known = shallowRef<ReadonlySet<string>>(new Set());
const sound = shallowRef<RunSound | null>(null);
const result = shallowRef<SlopeResult | null>(null);
const right = computed(() => {
  const { played, missed = [] } = result.value ?? {};
  const wrong = new Set(missed.map(({ id }) => id));
  return families.value.flatMap(({ partners }) => partners).filter(({ id }) => played?.has(id) && !wrong.has(id));
});

const shown = (pair: WordPair): PlayedPhrase => ({
  id: pair.id,
  text: fullPair(pair),
  meaning: meaningOf(pair, hintLang.value),
  example: pair.example,
  // An explanation in English is no translation: a card needs the learner's own language.
  savable: hintLang.value !== "en" && Boolean(pair.meanings[hintLang.value]),
});
const play = ref<HTMLElement | null>(null);
const doneTitle = ref<HTMLElement | null>(null);

async function begin(): Promise<void> {
  sound.value?.close();
  // Before the first wait: a phone lets sound out only from inside the tap.
  sound.value = new RunSound(true, saved.value.sound, "/slope/audio");
  const { kind, level, known: knowledge } = saved.value;
  try {
    const all = (await loadPart("slope-pairs", () => import("@polyglot/core/slope-pairs.json")))
      .default as unknown as readonly WordPair[];
    const fitting = all.filter((pair) => pair.kind === kind && pair.level === level);
    families.value = chooseFamilies(fitting, knowledge, dayOf(new Date()), Math.random);
  } catch {
    fail();
    return;
  }
  known.value = new Set(Object.keys(knowledge));
  game.value += 1;
  phase.value = "riding";
}

function turnSound(on: boolean): void {
  change({ sound: on });
  sound.value?.turn(on);
}

async function end(outcome: SlopeResult): Promise<void> {
  change({ known: remember(saved.value.known, outcome.played, dayOf(new Date())) });
  result.value = outcome;
  phase.value = "done";
  practiceStep("slope", "finished");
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

onBeforeUnmount(() => sound.value?.close());
</script>
