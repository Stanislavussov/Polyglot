<template>
  <section class="space-y-4">
    <BackLink href="/learn/games/" :label="t('web.learn.hub.group.play')" />
    <h1 class="page-title">{{ t("web.snake.title") }}</h1>

    <div v-if="answersStuck" role="alert" class="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">
      <span class="min-w-0">{{ t("web.snake.notSaved") }}</span>
      <button type="button" class="btn-secondary" @click="flushOutbox">{{ t("web.common.retry") }}</button>
    </div>

    <div v-if="phase === 'loading'" class="card"><MonsterLoader :label="t('web.common.loading')" /></div>
    <div v-else-if="phase === 'failed'" role="alert" class="card space-y-4">
      <p class="text-base">{{ t("web.common.error") }}</p>
      <button type="button" class="btn-primary" @click="snake.deal">{{ t("web.common.retry") }}</button>
    </div>
    <div v-else-if="phase === 'empty'" class="card space-y-4">
      <GameLanguage v-if="snake.emptyLanguage()" :code="snake.emptyLanguage() ?? ''" @pick="playInLanguage" />
      <p class="text-base text-ink-muted">{{ t("web.snake.empty") }}</p>
      <a class="btn-primary" href="/translate/">{{ t("web.review.emptyAction") }}</a>
    </div>

    <!-- Before the press is played (capture), so it can already end in a spoken word; a click alone is a key or a screen reader. -->
    <div v-else-if="view && game" ref="table" class="card scroll-mt-16 space-y-3 md:scroll-mt-4" @pointerup.capture="snake.wakeVoice" @click.capture="snake.wakeVoice">
      <div class="flex items-center justify-between gap-x-4">
        <!-- A shorter bar on a phone: beside the two buttons "Schritt 10 von 10" would wrap and push the board down. -->
        <StepProgress class="max-sm:[&>div]:w-16 max-sm:[&>div]:gap-0.5" :current="view.index + 1" :total="game.items.length" />
        <div class="flex shrink-0 items-center gap-3">
          <GameVoiceSwitch :access="audio" />
          <GameLanguage compact :code="game.languageCode" @pick="playInLanguage" />
        </div>
      </div>
      <div>
        <div class="flex min-h-6 items-center justify-between gap-3">
          <!-- In a mixed game the clue alone does not say which language to spell. -->
          <div class="flex min-w-0 flex-wrap items-center gap-x-3">
            <LangBadge v-if="game.languageCode === ALL_LANGUAGES" :code="itemLang" />
            <p v-if="kind" class="word-tag min-w-0">{{ kind }}</p>
          </div>
          <p class="shrink-0 text-sm text-ink-muted">{{ t("web.snake.score", { score: game.score }) }}</p>
        </div>
        <h2 ref="clue" tabindex="-1" class="break-words text-2xl font-semibold outline-none">{{ view.item.clue }}</h2>
      </div>
      <!-- Above the board, where a hand never covers it; the height is held, so the board stays put while words and messages change. -->
      <div class="grid min-h-14 grid-cols-[2.25rem_minmax(0,1fr)_2.25rem] items-center gap-2 text-center">
        <div class="col-start-2">
          <p v-if="view.tone === 'solved' || view.tone === 'answer'" :class="['text-xl font-semibold', WORD_TONE[view.tone]]">
            <GameWord :item="view.item" :lang="itemLang" :audio="audio" :words="snake.words" @open="onWordOpen" />
          </p>
          <p v-else-if="built" :lang="itemLang" :class="['break-words text-xl font-semibold', WORD_TONE[view.tone]]">{{ built }}</p>
          <!-- The answer stands right above as a word to open; said once more only to a screen reader. -->
          <p role="status" :class="['text-sm', view.tone === 'answer' ? 'sr-only' : status.kind === 'intro' ? 'text-ink-muted' : 'font-semibold']">{{ snake.message() }}</p>
        </div>
        <button v-if="view.tone === 'play' && view.chain.length > 0" type="button" class="btn-icon" :aria-label="t('web.snake.reset')" :title="t('web.snake.reset')" @click="reset">
          <RotateCcw class="size-4" aria-hidden="true" />
        </button>
      </div>
      <SnakeBoard :board="view.board" :chain="view.chain" :hint="view.hint" :tone="view.tone" :lang="itemLang" @act="snake.act" />
      <div class="mx-auto grid max-w-md grid-cols-2 gap-2 pt-1">
        <button v-if="view.tone === 'answer'" ref="nextButton" type="button" class="btn-primary col-span-2" @click="goOn">{{ t("web.snake.next") }}</button>
        <template v-else>
          <button type="button" class="btn-secondary !px-3" @click="snake.act({ type: 'hint' })"><Lightbulb class="size-4 shrink-0" aria-hidden="true" />{{ t("web.snake.hint") }}</button>
          <button type="button" class="btn-secondary !px-3" @click="skip"><SkipForward class="size-4 shrink-0" aria-hidden="true" />{{ t("web.snake.skip") }}</button>
        </template>
      </div>
      <GameHistory v-if="history.length > 0" :list="history" :audio="audio" :words="snake.words" @open="onWordOpen" />
    </div>

    <div v-else-if="finished && game && summary" class="card space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 ref="doneTitle" tabindex="-1" class="text-2xl font-semibold outline-none">{{ t("web.snake.done") }}</h2>
        <GameLanguage :code="game.languageCode" @pick="playInLanguage" />
      </div>
      <p class="text-base text-ink-muted">{{ t("web.snake.doneText", { solved: summary.solved, total: summary.total, score: summary.score }) }}</p>
      <GameWordList :list="snake.results()" :audio="audio" :words="snake.words" @open="onWordOpen" />
      <div class="page-action">
        <button type="button" class="btn-primary w-full sm:w-auto" @click="snake.deal">{{ t("web.snake.again") }}</button>
      </div>
      <GameNext game="snake" :language="game.languageCode" :missed="snake.missed()" />
      <GameHistory v-if="history.length > 0" :list="history" :audio="audio" :words="snake.words" @open="onWordOpen" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { ALL_LANGUAGES } from "@polyglot/core/word-snake";
import { Lightbulb, RotateCcw, SkipForward } from "lucide-vue-next";
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { type BoardTone, createSnakeGame, summaryOf } from "../client/snake-game";
import { pathStageIn } from "../lib/path-stage";
import { t } from "../vue/i18n";
import { answersStuck, flushOutbox } from "../vue/outbox";
import { fieldsOf, useScreen } from "../vue/use-screen";
import BackLink from "./BackLink.vue";
import GameHistory from "./GameHistory.vue";
import GameLanguage from "./GameLanguage.vue";
import GameNext from "./GameNext.vue";
import GameVoiceSwitch from "./GameVoiceSwitch.vue";
import GameWord from "./GameWord.vue";
import GameWordList from "./GameWordList.vue";
import LangBadge from "./LangBadge.vue";
import MonsterLoader from "./MonsterLoader.vue";
import SnakeBoard from "./SnakeBoard.vue";
import StepProgress from "./StepProgress.vue";

const WORD_TONE: Record<BoardTone, string> = {
  play: "text-primary",
  answer: "text-primary",
  solved: "text-hue-green",
  missed: "text-danger",
};

const snake = useScreen(createSnakeGame, pathStageIn(window.location.search));
const { audio, game, phase, status } = fieldsOf(snake);
const view = computed(snake.view);
const finished = computed(snake.finished);
const history = computed(snake.history);
const itemLang = computed(snake.itemLang);
const built = computed(snake.built);
const kind = computed(snake.kind);
const summary = computed(() => summaryOf(snake.get()));

const table = ref<HTMLElement | null>(null);
const clue = ref<HTMLElement | null>(null);
const nextButton = ref<HTMLElement | null>(null);
const doneTitle = ref<HTMLElement | null>(null);

// Opening the word on show holds it. Closing a finished one deals the next, as the timer would have; a skipped one
// still has its "Next" to press.
function onWordOpen(opened: boolean): void {
  if (opened) snake.pause();
  else if (view.value?.tone === "solved") void goOn();
}

const toClue = () => clue.value?.focus({ preventScroll: true });

// The pressed button is gone afterwards, so focus follows the eye: Skip to Next, Next to the clue of the new word.
async function goOn(): Promise<void> {
  snake.next();
  await nextTick();
  toClue();
}

// A skipped word leaves by itself and takes the focused "Next" with it.
watch(
  () => view.value?.tone,
  async (now, before) => {
    if (before !== "answer" || now !== "play") return;
    await nextTick();
    if (document.activeElement === document.body) toClue();
  },
);

// The button leaves with the letters it cleared.
function reset(): void {
  snake.act({ type: "clear" });
  toClue();
}

async function playInLanguage(code: string): Promise<void> {
  await snake.playIn(code);
  await nextTick();
  toClue();
}

async function skip(): Promise<void> {
  snake.act({ type: "skip" });
  await nextTick();
  nextButton.value?.focus({ preventScroll: true });
}

watch(finished, async (done) => {
  if (!done) return;
  await nextTick();
  doneTitle.value?.focus();
});

// A new game starts with all of it in view.
watch(phase, async (now) => {
  if (now !== "ready") return;
  await nextTick();
  table.value?.scrollIntoView({ block: "start" });
});

onMounted(snake.open);
</script>
