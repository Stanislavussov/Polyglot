<template>
  <section class="space-y-4">
    <BackLink href="/learn/" :label="t('web.learn.back')" />
    <h1 class="page-title">{{ t("web.snake.title") }}</h1>

    <div v-if="saveFailed" role="alert" class="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">
      <span class="min-w-0">{{ t("web.snake.notSaved") }}</span>
      <button type="button" class="btn-secondary" @click="send">{{ t("web.common.retry") }}</button>
    </div>

    <div v-if="phase === 'loading'" class="card"><MonsterLoader :label="t('web.common.loading')" /></div>
    <div v-else-if="phase === 'failed'" role="alert" class="card space-y-4">
      <p class="text-base">{{ t("web.common.error") }}</p>
      <button type="button" class="btn-primary" @click="deal">{{ t("web.common.retry") }}</button>
    </div>
    <div v-else-if="phase === 'empty'" class="card space-y-4">
      <GameLanguage v-if="emptyLanguage" :code="emptyLanguage" @pick="playInLanguage" />
      <p class="text-base text-ink-muted">{{ t("web.snake.empty") }}</p>
      <a class="btn-primary" href="/translate/">{{ t("web.review.emptyAction") }}</a>
    </div>

    <div v-else-if="view && game" ref="table" class="card scroll-mt-16 space-y-3 md:scroll-mt-4">
      <div class="flex items-center justify-between gap-x-4">
        <StepProgress :current="view.index + 1" :total="game.items.length" />
        <GameLanguage compact :code="game.languageCode" @pick="playInLanguage" />
      </div>
      <div>
        <div class="flex min-h-6 items-baseline justify-between gap-3">
          <p class="word-tag min-w-0">{{ kindLabel }}</p>
          <p class="shrink-0 text-sm text-ink-muted">{{ t("web.snake.score", { score: game.score }) }}</p>
        </div>
        <h2 ref="clue" tabindex="-1" class="break-words text-2xl font-semibold outline-none">{{ view.item.clue }}</h2>
      </div>
      <!-- Above the board, where a hand never covers it; the height is held, so the board stays put while words and messages change. -->
      <div class="grid min-h-14 grid-cols-[2.25rem_minmax(0,1fr)_2.25rem] items-center gap-2 text-center">
        <div class="col-start-2">
          <p v-if="view.tone === 'solved' || view.tone === 'answer'" :class="['text-xl font-semibold', WORD_TONE[view.tone]]">
            <GameWord v-bind="wordProps(view.item)" @open="onWordOpen" @change="changeWord(view.item, $event)" />
          </p>
          <p v-else-if="built" :lang="game.languageCode" :class="['break-words text-xl font-semibold', WORD_TONE[view.tone]]">{{ built }}</p>
          <!-- The answer stands right above as a word to open; said once more only to a screen reader. -->
          <p role="status" :class="['text-sm', view.tone === 'answer' ? 'sr-only' : status.kind === 'intro' ? 'text-ink-muted' : 'font-semibold']">{{ message }}</p>
        </div>
        <button v-if="view.tone === 'play' && view.chain.length > 0" type="button" class="btn-icon" :aria-label="t('web.snake.reset')" :title="t('web.snake.reset')" @click="reset">
          <RotateCcw class="size-4" aria-hidden="true" />
        </button>
      </div>
      <SnakeBoard :board="view.board" :chain="view.chain" :hint="view.hint" :tone="view.tone" :lang="game.languageCode" @act="act" />
      <div class="mx-auto grid max-w-md grid-cols-2 gap-2 pt-1">
        <button v-if="view.tone === 'answer'" ref="nextButton" type="button" class="btn-primary col-span-2" @click="goOn">{{ t("web.snake.next") }}</button>
        <template v-else>
          <button type="button" class="btn-secondary" @click="act({ type: 'hint' })"><Lightbulb class="size-4" aria-hidden="true" />{{ t("web.snake.hint") }}</button>
          <button type="button" class="btn-secondary" @click="skip"><SkipForward class="size-4" aria-hidden="true" />{{ t("web.snake.skip") }}</button>
        </template>
      </div>
    </div>

    <div v-else-if="finished && game && summary" class="card space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 ref="doneTitle" tabindex="-1" class="text-2xl font-semibold outline-none">{{ t("web.snake.done") }}</h2>
        <GameLanguage :code="game.languageCode" @pick="playInLanguage" />
      </div>
      <p class="text-base text-ink-muted">{{ t("web.snake.doneText", { solved: summary.solved, total: summary.total, score: summary.score }) }}</p>
      <ul class="divide-y divide-line">
        <li v-for="(item, index) in game.items" :key="index" class="flex items-start justify-between gap-3 py-3">
          <div class="min-w-0">
            <p class="text-base font-semibold"><GameWord v-bind="wordProps(item)" @open="onWordOpen" @change="changeWord(item, $event)" /></p>
            <p v-if="showGameTranslation" class="mt-1 break-words text-sm text-ink-muted">{{ item.clue }}</p>
            <p v-if="saveState(item) === 'unsaved'" class="mt-1 text-sm text-primary">{{ t("web.games.newWord") }}</p>
          </div>
          <p class="flex shrink-0 items-center gap-1.5 pt-0.5 text-sm text-ink-muted">
            <component :is="RESULT[game.results[index] ?? 'skipped'].icon" class="size-4 shrink-0" aria-hidden="true" />{{ t(RESULT[game.results[index] ?? "skipped"].label) }}
          </p>
        </li>
      </ul>
      <button type="button" class="btn-primary w-full sm:w-auto" @click="deal">{{ t("web.snake.again") }}</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { SnakeItem, SnakeResult } from "@polyglot/core/word-snake";
import { Check, Lightbulb, RotateCcw, SkipForward } from "lucide-vue-next";
import { type Component, computed, nextTick, onMounted, ref, watch } from "vue";
import { t } from "../lib/i18n";
import { settings } from "../lib/settings-store";
import { type BoardTone, useSnakeGame } from "../lib/use-snake-game";
import { showGameTranslation } from "../lib/word-game-settings";
import BackLink from "./BackLink.vue";
import GameLanguage from "./GameLanguage.vue";
import GameWord from "./GameWord.vue";
import MonsterLoader from "./MonsterLoader.vue";
import SnakeBoard from "./SnakeBoard.vue";
import StepProgress from "./StepProgress.vue";

const KIND_LABEL: Partial<Record<SnakeItem["kind"], string>> = {
  phrasal_verb: "web.snake.phrasalVerb",
  expression: "web.snake.phrase",
};
const RESULT: Record<SnakeResult, { icon: Component; label: string }> = {
  solved: { icon: Check, label: "web.snake.result.solved" },
  helped: { icon: Lightbulb, label: "web.snake.result.helped" },
  skipped: { icon: SkipForward, label: "web.snake.result.skipped" },
};

const WORD_TONE: Record<BoardTone, string> = {
  play: "text-primary",
  answer: "text-primary",
  solved: "text-hue-green",
  missed: "text-danger",
};

const {
  act,
  audio,
  deal,
  finished,
  game,
  language,
  next,
  open,
  pause,
  phase,
  playIn,
  removeWord,
  restoreWord,
  saveFailed,
  saveState,
  saveWord,
  savingWord,
  send,
  status,
  summary,
  view,
} = useSnakeGame();
const wordFailed = ref(false);
const table = ref<HTMLElement | null>(null);
const clue = ref<HTMLElement | null>(null);
const nextButton = ref<HTMLElement | null>(null);
const doneTitle = ref<HTMLElement | null>(null);

const kindLabel = computed(() => {
  const item = view.value?.item;
  if (!item) return "";
  const kind = KIND_LABEL[item.kind];
  return [kind && t(kind), saveState(item) === "unsaved" && t("web.games.newWord")].filter(Boolean).join(" · ");
});

const emptyLanguage = computed(() => language.value ?? settings.value?.learningLangs[0]);

function wordProps(item: SnakeItem) {
  return {
    item,
    lang: game.value?.languageCode ?? "",
    audio: audio.value,
    state: saveState(item),
    pending: savingWord.value,
    failed: wordFailed.value,
  };
}

async function changeWord(item: SnakeItem, change: "save" | "remove" | "restore"): Promise<void> {
  const run = { save: saveWord, remove: removeWord, restore: restoreWord }[change];
  wordFailed.value = !(await run(item));
}

// Opening the word on show holds it. Closing a finished one deals the next, as the timer would have; a skipped one
// still has its "Next" to press.
function onWordOpen(opened: boolean): void {
  wordFailed.value = false;
  if (opened) pause();
  else if (view.value?.tone === "solved") void goOn();
}

/** What the snake spells so far. */
const built = computed(() => {
  const shown = view.value;
  if (!shown) return "";
  return shown.chain.reduce((text, cell, i) => {
    const token = shown.board.cells[cell];
    const before = shown.board.cells[shown.chain[i - 1] ?? -1];
    const spaced = text !== "" && (token?.type === "tile" || before?.type === "tile");
    return `${text}${spaced ? " " : ""}${token?.value ?? ""}`;
  }, "");
});

const message = computed(() => {
  const now = status.value;
  switch (now.kind) {
    case "intro":
      return built.value ? "" : t("web.snake.intro");
    case "missed":
      return now.hint ? t("web.snake.missedHint", { next: now.hint }) : t("web.snake.missed");
    case "hint":
      return t("web.snake.nextTile", { next: now.hint });
    case "solved":
      return now.streak > 1 ? t("web.snake.solvedStreak", { count: now.streak }) : t("web.snake.solved");
    case "answer":
      return t("web.snake.answer", { answer: now.answer });
  }
});

// The pressed button is gone afterwards, so focus follows the eye: Skip to Next, Next to the clue of the new word.
async function goOn(): Promise<void> {
  next();
  await nextTick();
  clue.value?.focus({ preventScroll: true });
}

// A skipped word leaves by itself and takes the focused "Next" with it.
watch(
  () => view.value?.tone,
  async (now, before) => {
    if (before !== "answer" || now !== "play") return;
    await nextTick();
    if (document.activeElement === document.body) clue.value?.focus({ preventScroll: true });
  },
);

// The button leaves with the letters it cleared.
function reset(): void {
  act({ type: "clear" });
  clue.value?.focus({ preventScroll: true });
}

async function playInLanguage(code: string): Promise<void> {
  await playIn(code);
  await nextTick();
  clue.value?.focus({ preventScroll: true });
}

async function skip(): Promise<void> {
  act({ type: "skip" });
  await nextTick();
  nextButton.value?.focus({ preventScroll: true });
}

watch(finished, async (done) => {
  if (!done) return;
  await nextTick();
  doneTitle.value?.focus();
});

// The page cannot be scrolled from the board, so a new game starts with all of it in view.
watch(phase, async (now) => {
  if (now !== "ready") return;
  await nextTick();
  table.value?.scrollIntoView({ block: "start" });
});

onMounted(open);
</script>
