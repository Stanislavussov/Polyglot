<template>
  <section class="space-y-4">
    <BackLink href="/learn/games/" :label="t('web.learn.hub.group.play')" />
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

    <!-- Before the press is played (capture), so it can already end in a spoken word; a click alone is a key or a screen reader. -->
    <div v-else-if="view && game" ref="table" class="game-type card scroll-mt-16 space-y-3 md:scroll-mt-4" @pointerup.capture="wakeVoice" @click.capture="wakeVoice">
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
            <p v-if="kindLabel" class="word-tag min-w-0">{{ kindLabel }}</p>
          </div>
          <p class="shrink-0 text-sm text-ink-muted">{{ t("web.snake.score", { score: game.score }) }}</p>
        </div>
        <h2 ref="clue" tabindex="-1" class="break-words text-2xl font-semibold outline-none">{{ view.item.clue }}</h2>
      </div>
      <!-- Above the board, where a hand never covers it; the height is held, so the board stays put while words and messages change. -->
      <div class="grid min-h-14 grid-cols-[2.25rem_minmax(0,1fr)_2.25rem] items-center gap-2 text-center">
        <div class="col-start-2">
          <p v-if="view.tone === 'solved' || view.tone === 'answer'" :class="['text-xl font-semibold', WORD_TONE[view.tone]]">
            <GameWord v-bind="wordProps({ item: view.item, language: itemLang })" @open="onWordOpen" @change="changeWord({ item: view.item, language: itemLang }, $event)" />
          </p>
          <p v-else-if="built" :lang="itemLang" :class="['break-words text-xl font-semibold', WORD_TONE[view.tone]]">{{ built }}</p>
          <!-- The answer stands right above as a word to open; said once more only to a screen reader. -->
          <p role="status" :class="['text-sm', view.tone === 'answer' ? 'sr-only' : status.kind === 'intro' ? 'text-ink-muted' : 'font-semibold']">{{ message }}</p>
        </div>
        <button v-if="view.tone === 'play' && view.chain.length > 0" type="button" class="btn-icon" :aria-label="t('web.snake.reset')" :title="t('web.snake.reset')" @click="reset">
          <RotateCcw class="size-4" aria-hidden="true" />
        </button>
      </div>
      <SnakeBoard :board="view.board" :chain="view.chain" :hint="view.hint" :tone="view.tone" :lang="itemLang" @act="act" />
      <div class="mx-auto grid max-w-md grid-cols-2 gap-2 pt-1">
        <button v-if="view.tone === 'answer'" ref="nextButton" type="button" class="btn-primary col-span-2" @click="goOn">{{ t("web.snake.next") }}</button>
        <template v-else>
          <button type="button" class="btn-secondary !px-3" @click="act({ type: 'hint' })"><Lightbulb class="size-4 shrink-0" aria-hidden="true" />{{ t("web.snake.hint") }}</button>
          <button type="button" class="btn-secondary !px-3" @click="skip"><SkipForward class="size-4 shrink-0" aria-hidden="true" />{{ t("web.snake.skip") }}</button>
        </template>
      </div>
      <GameHistory v-if="history.length > 0" :words="history" :props-of="wordProps" @open="onWordOpen" @change="changeWord" />
    </div>

    <div v-else-if="finished && game && summary" class="card space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 ref="doneTitle" tabindex="-1" class="text-2xl font-semibold outline-none">{{ t("web.snake.done") }}</h2>
        <GameLanguage :code="game.languageCode" @pick="playInLanguage" />
      </div>
      <p class="text-base text-ink-muted">{{ t("web.snake.doneText", { solved: summary.solved, total: summary.total, score: summary.score }) }}</p>
      <GameWordList :words="results" :props-of="wordProps" @open="onWordOpen" @change="changeWord" />
      <div class="page-action">
        <button type="button" class="btn-primary w-full sm:w-auto" @click="deal">{{ t("web.snake.again") }}</button>
      </div>
      <GameNext game="snake" :language="game.languageCode" :missed="missed" />
      <GameHistory v-if="history.length > 0" :words="history" :props-of="wordProps" @open="onWordOpen" @change="changeWord" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { ALL_LANGUAGES, type SnakeItem, snakeItemLang, spelledText } from "@polyglot/core/word-snake";
import { Lightbulb, RotateCcw, SkipForward } from "lucide-vue-next";
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { t } from "../lib/i18n";
import { pathStageIn } from "../lib/path-stage";
import { settings } from "../lib/settings-store";
import { type BoardTone, useSnakeGame } from "../lib/use-snake-game";
import type { HistoryWord } from "../lib/snake-store";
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

const KIND_LABEL: Partial<Record<SnakeItem["kind"], string>> = {
  phrasal_verb: "web.snake.phrasalVerb",
  expression: "web.snake.phrase",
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
  history,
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
  wakeVoice,
} = useSnakeGame(pathStageIn(window.location.search));
const wordFailed = ref<string | null>(null);
const keyOf = ({ item: { answer }, language: code }: GameWordRef) => `${code}:${answer}`;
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

/** The language of the word on the board. */
const itemLang = computed(() => (game.value && view.value ? snakeItemLang(game.value, view.value.item) : ""));

const emptyLanguage = computed(() => language.value ?? settings.value?.learningLangs[0]);

const results = computed<HistoryWord[]>(() => {
  const played = game.value;
  if (!played) return [];
  return played.items.map((item, i) => ({ item, language: snakeItemLang(played, item), result: played.results[i] ?? "skipped" }));
});

/** Not built without help, as the count above says it. */
const missed = computed(() =>
  results.value.flatMap(({ item, result }) => (result !== "solved" && saveState(item) !== "removed" ? [item] : [])),
);

type GameWordRef = Pick<HistoryWord, "item" | "language">;

function wordProps({ item, language }: GameWordRef) {
  return {
    item,
    lang: language,
    audio: audio.value,
    state: saveState(item),
    pending: savingWord.value,
    failed: wordFailed.value === keyOf({ item, language }),
  };
}

async function changeWord({ item, language: code }: GameWordRef, change: "save" | "remove" | "restore"): Promise<void> {
  const run = { save: saveWord, remove: removeWord, restore: restoreWord }[change];
  const key = keyOf({ item, language: code });
  if (!(await run(item, code))) wordFailed.value = key;
  else if (wordFailed.value === key) wordFailed.value = null;
}

// Opening the word on show holds it. Closing a finished one deals the next, as the timer would have; a skipped one
// still has its "Next" to press.
function onWordOpen(opened: boolean): void {
  wordFailed.value = null;
  if (opened) pause();
  else if (view.value?.tone === "solved") void goOn();
}

/** What the snake spells so far. */
const built = computed(() => {
  const shown = view.value;
  if (!shown) return "";
  const tokens = shown.chain.flatMap((cell) => shown.board.cells[cell] ?? []);
  return spelledText(shown.item, tokens);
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

// A new game starts with all of it in view.
watch(phase, async (now) => {
  if (now !== "ready") return;
  await nextTick();
  table.value?.scrollIntoView({ block: "start" });
});

onMounted(open);
</script>
