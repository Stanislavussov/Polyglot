<template>
  <section class="space-y-4">
    <BackLink href="/learn/" :label="t('web.learn.back')" />
    <h1 class="page-title">{{ t("web.feed.title") }}</h1>

    <div v-if="saveFailed" role="alert" class="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">
      <span class="min-w-0">{{ t("web.snake.notSaved") }}</span>
      <button type="button" class="btn-secondary" @click="send">{{ t("web.common.retry") }}</button>
    </div>

    <div v-if="phase === 'loading'" class="card"><MonsterLoader :label="t('web.common.loading')" /></div>
    <div v-else-if="phase === 'failed'" role="alert" class="card space-y-4">
      <p class="text-base">{{ t("web.common.error") }}</p>
      <button type="button" class="btn-primary" @click="open">{{ t("web.common.retry") }}</button>
    </div>
    <div v-else-if="phase === 'empty'" class="card space-y-4">
      <p class="text-base text-ink-muted">{{ t("web.snake.empty") }}</p>
      <a class="btn-primary" href="/translate/">{{ t("web.review.emptyAction") }}</a>
    </div>

    <template v-else-if="phase === 'intro'">
      <div class="card space-y-5">
        <div class="h-28"><FeedMonster mood="open" /></div>
        <div class="space-y-1">
          <p class="text-base">{{ t("web.feed.intro") }}</p>
          <p class="text-sm text-ink-muted [@media(hover:none)]:hidden">{{ t("web.feed.keys") }}</p>
          <p v-if="best > 0" class="text-sm text-ink-muted">{{ t("web.feed.best", { score: best }) }}</p>
        </div>
        <FeedLanguages :model-value="language" @update:model-value="pickLanguage" />
        <label class="flex min-h-11 cursor-pointer items-center justify-between gap-4">
          <span class="min-w-0">
            <span class="block text-base">{{ t("web.feed.calm") }}</span>
            <span class="mt-1 block text-sm text-ink-muted">{{ t("web.feed.calmHint") }}</span>
          </span>
          <input v-model="calm" type="checkbox" role="switch" class="switch" />
        </label>
        <button type="button" class="btn-primary w-full sm:w-auto" @click="begin">{{ t("web.feed.start") }}</button>
      </div>
      <!-- Words met last time and not kept: this is their second chance before the new game brings others. -->
      <div v-if="fresh.length > 0" class="card space-y-3">
        <div>
          <h2 class="text-2xl font-semibold">{{ t("web.feed.lastWords") }}</h2>
          <p class="mt-1 text-base text-ink-muted">{{ t("web.feed.lastHint") }}</p>
        </div>
        <FeedWordList v-bind="listProps" :words="fresh.map((item) => ({ item }))" @open="wordFailed = false" @change="changeWord" />
        <button v-if="unsaved.length > 0" type="button" class="btn-secondary w-full sm:w-auto" :disabled="savingWord" @click="saveAll">{{ t("web.feed.saveAll") }}</button>
        <p role="status" :class="['text-sm', { 'text-danger': allFailed, 'sr-only': !allMessage }]">{{ allMessage }}</p>
      </div>
    </template>

    <div v-else-if="view && game" ref="table" class="playing card scroll-mt-16 space-y-3 md:scroll-mt-4">
      <div class="flex min-h-9 items-center justify-between gap-3">
        <p class="flex shrink-0 gap-1" role="img" :aria-label="t('web.feed.lives', { count: game.lives })">
          <Heart v-for="n in FEED_LIVES" :key="n" :class="['size-5', n <= game.lives ? 'fill-current text-hue-red' : 'text-control-line']" aria-hidden="true" />
        </p>
        <p class="min-w-0 flex-1 text-right text-sm text-ink-muted">{{ t("web.snake.score", { score: game.score }) }}</p>
        <button type="button" class="btn-icon shrink-0" :aria-label="t('web.feed.pause')" :title="t('web.feed.pause')" :disabled="view.tone !== 'play'" @click="pause"><Pause class="size-4" aria-hidden="true" /></button>
      </div>
      <!-- The language stands in the order itself: apart from it, it was missed and a word in another language was fed. -->
      <h2 ref="clue" tabindex="-1" class="min-w-0 outline-none">
        <span class="flex flex-wrap items-center gap-x-2 text-sm text-ink-muted">{{ t("web.feed.wants") }} <LangBadge :code="view.item.lang" /></span>
        <!-- Never clamped, and a new element for every order: an iPhone painted a clamped word cut in mid-letter with room to spare. -->
        <span :key="view.index" :class="['block break-words font-semibold', clueSize]">{{ view.item.clue }}</span>
      </h2>
      <div class="stage-slot relative max-sm:-mx-2">
        <FeedStage :view="view" :label="`${t('web.feed.wants')}: ${view.item.clue}, ${languageName(view.item.lang)}`" :seconds="seconds" :streak="game.streak" :paused="paused" :calm="calm" @play="play" />
        <div v-if="paused" class="absolute inset-0 grid place-content-center gap-4 rounded-2xl bg-surface-muted text-center">
          <p class="text-2xl font-semibold">{{ t("web.feed.paused") }}</p>
          <button ref="resumeButton" type="button" class="btn-primary" @click="resume">{{ t("web.feed.resume") }}</button>
        </div>
        <button v-if="view.tone === 'missed'" ref="nextButton" type="button" class="btn-primary absolute bottom-3 right-3 whitespace-nowrap" @click="next">{{ t("web.snake.next") }}</button>
      </div>
      <!-- The height is held, so the stage stays put while messages change. -->
      <div class="flex min-h-12 items-center">
        <p role="status" class="min-w-0 break-words text-sm font-semibold">{{ message }}</p>
      </div>
    </div>

    <div v-else-if="phase === 'done' && game" class="card space-y-4">
      <h2 ref="doneTitle" tabindex="-1" class="text-2xl font-semibold outline-none">{{ t("web.snake.done") }}</h2>
      <p class="text-base text-ink-muted">{{ t("web.feed.doneText", { fed, total: played.length, score: game.score }) }} {{ t("web.feed.best", { score: best }) }}</p>
      <FeedLanguages :model-value="language" @update:model-value="pickLanguage" />
      <div class="flex flex-wrap gap-2">
        <button type="button" class="btn-primary max-sm:w-full" @click="playAgain">{{ t("web.snake.again") }}</button>
        <button v-if="unsaved.length > 0" type="button" class="btn-secondary max-sm:w-full" :disabled="savingWord" @click="saveAll">{{ t("web.feed.saveAll") }}</button>
      </div>
      <p role="status" :class="['text-sm', { 'text-danger': allFailed, 'sr-only': !allMessage }]">{{ allMessage }}</p>
      <FeedWordList v-bind="listProps" :words="played" @open="wordFailed = false" @change="changeWord" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { FEED_LIVES, type FeedItem } from "@polyglot/core/word-feed";
import { Heart, Pause } from "lucide-vue-next";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { t } from "../lib/i18n";
import { languageName } from "../lib/settings-store";
import { useFeedGame } from "../lib/use-feed-game";
import BackLink from "./BackLink.vue";
import FeedLanguages from "./FeedLanguages.vue";
import FeedMonster from "./FeedMonster.vue";
import FeedStage from "./FeedStage.vue";
import FeedWordList from "./FeedWordList.vue";
import LangBadge from "./LangBadge.vue";
import MonsterLoader from "./MonsterLoader.vue";

const {
  again,
  audio,
  best,
  calm,
  fresh,
  game,
  goOn,
  language,
  open,
  paused,
  phase,
  pickLanguage,
  play,
  played,
  removeWord,
  restoreWord,
  saveFailed,
  saveState,
  saveWords,
  savingWord,
  seconds,
  send,
  start,
  unsaved,
  view,
} = useFeedGame();

const table = ref<HTMLElement | null>(null);
const clue = ref<HTMLElement | null>(null);
const nextButton = ref<HTMLElement | null>(null);
const resumeButton = ref<HTMLElement | null>(null);
const doneTitle = ref<HTMLElement | null>(null);
const wordFailed = ref(false);
const allFailed = ref(false);
const allSaved = ref(false);

const fed = computed(() => played.value.filter(({ result }) => result === "fed").length);
const listProps = computed(() => ({
  audio: audio.value,
  stateOf: saveState,
  pending: savingWord.value,
  failed: wordFailed.value,
}));
const allMessage = computed(() =>
  allFailed.value ? t("web.common.error") : allSaved.value ? t("web.feed.savedAll") : "",
);

const message = computed(() => {
  const now = view.value;
  if (!now || now.tone === "play") return "";
  if (now.tone === "fed") {
    const count = game.value?.streak ?? 0;
    return count > 1 ? t("web.feed.fedStreak", { count }) : t("web.feed.fed");
  }
  const { answer, lang, options } = now.item;
  const given = now.choice === null ? undefined : options[now.choice];
  if (!given) return t("web.feed.late", { answer });
  return given.lang === lang
    ? t("web.feed.wrong", { meaning: given.meaning, answer })
    : t("web.feed.wrongLang", { language: languageName(given.lang), answer });
});

async function changeWord(item: FeedItem, change: "save" | "remove" | "restore"): Promise<void> {
  const run = { save: (word: FeedItem) => saveWords([word]), remove: removeWord, restore: restoreWord }[change];
  wordFailed.value = !(await run(item));
}

async function saveAll(): Promise<void> {
  allFailed.value = !(await saveWords(unsaved.value));
  allSaved.value = !allFailed.value;
}

function begin(): void {
  allSaved.value = false;
  allFailed.value = false;
  void start();
}

async function playAgain(): Promise<void> {
  allSaved.value = false;
  allFailed.value = false;
  await again();
}

function pause(): void {
  if (view.value?.tone === "play") paused.value = true;
}

/** A long order takes smaller type, so it stays within two lines and the stage keeps its height. */
const clueSize = computed(() => {
  const letters = Array.from(view.value?.item.clue ?? "").length;
  if (letters <= 20) return "text-2xl";
  return letters <= 32 ? "text-xl" : "text-base";
});

async function toClue(): Promise<void> {
  await nextTick();
  clue.value?.focus({ preventScroll: true });
}

// The pressed button is gone afterwards, so focus goes back to what the monster wants.
function resume(): void {
  paused.value = false;
  void toClue();
}
// The button comes up under the finger that has just fed the wrong sweet; the same press must not skip the answer.
const MISS_GUARD_MS = 350;
let missedAt = 0;
function next(): void {
  if (performance.now() - missedAt < MISS_GUARD_MS) return;
  goOn();
  void toClue();
}

watch(paused, async (now) => {
  if (!now) return;
  await nextTick();
  resumeButton.value?.focus({ preventScroll: true });
});
watch(
  () => view.value?.tone,
  async (tone) => {
    if (tone !== "missed") return;
    missedAt = performance.now();
    await nextTick();
    nextButton.value?.focus({ preventScroll: true });
  },
);
// The page cannot be scrolled from the stage, so a game starts with all of it in view.
watch(phase, async (now) => {
  if (now === "playing") {
    await toClue();
    table.value?.scrollIntoView({ block: "start" });
  }
  if (now === "done") {
    await nextTick();
    doneTitle.value?.focus();
  }
});

// Nobody watches a game in a hidden tab.
const onHidden = () => {
  if (document.hidden) pause();
};
onMounted(() => {
  document.addEventListener("visibilitychange", onHidden);
  void open();
});
onBeforeUnmount(() => document.removeEventListener("visibilitychange", onHidden));
</script>

<style scoped>
/* A phone on its side has no height left between the header and the dock, so there the game covers both:
   what the monster wants on the left, the stage on the right. */
@media (max-height: 480px) and (orientation: landscape) {
  .playing {
    position: fixed;
    inset: 0;
    z-index: 50;
    /* The page's vertical rhythm (space-y) would push the cover down. */
    margin: 0 !important;
    display: grid;
    grid-template: auto minmax(0, 1fr) auto / minmax(0, 2fr) minmax(0, 5fr);
    column-gap: 1rem;
    border-radius: 0;
    padding: max(0.75rem, env(safe-area-inset-top)) max(1rem, env(safe-area-inset-right)) max(0.75rem, env(safe-area-inset-bottom)) max(1rem, env(safe-area-inset-left));
  }
  .playing > .stage-slot {
    grid-area: 1 / 2 / -1 / 3;
    margin: 0;
  }
}
</style>
