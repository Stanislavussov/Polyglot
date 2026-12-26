<template>
  <section class="space-y-4">
    <BackLink href="/learn/games/" :label="t('web.learn.hub.group.play')" />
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
        <!-- Side by side: with the monster on a row of its own the Play button fell under the dock. -->
        <div class="flex items-center gap-4">
          <div class="h-20 shrink-0"><FeedMonster mood="open" /></div>
          <h2 class="min-w-0 text-2xl font-semibold">
            {{ t("web.feed.level", { level }) }}
            <span v-if="stars > 0" class="flex items-center gap-1 text-base text-ink-muted" role="img" :aria-label="t('web.feed.stars', { count: stars })"><Star class="earned size-5" aria-hidden="true" />{{ stars }}</span>
          </h2>
        </div>
        <p class="text-base">{{ t(byEar ? "web.feed.ear.intro" : "web.feed.intro") }}</p>
        <FeedLanguages :model-value="language" @update:model-value="pickLanguage" />
        <FeedWay :by-ear="byEar" :access="audio" @pick="pickWay" @locked="showPlansFor" />
        <SceneTime />
        <label class="flex min-h-11 cursor-pointer items-center justify-between gap-4">
          <span class="min-w-0 text-base">{{ t("web.feed.calm") }}</span>
          <input v-model="calm" type="checkbox" role="switch" class="switch" />
        </label>
        <label class="flex min-h-11 cursor-pointer items-center justify-between gap-4">
          <span class="min-w-0">
            <span class="block text-base">{{ t("web.games.threeLives") }}</span>
            <span class="mt-1 block text-sm text-ink-muted">{{ t("web.games.threeLivesHint") }}</span>
          </span>
          <input v-model="threeLives" type="checkbox" role="switch" class="switch" />
        </label>
        <div class="page-action">
          <button type="button" class="btn-primary w-full sm:w-auto" @click="begin">{{ t("web.feed.start") }}</button>
        </div>
      </div>
      <!-- Words met last time and not kept: this is their second chance before the new game brings others. -->
      <div v-if="fresh.length > 0" class="card space-y-3">
        <h2 class="text-2xl font-semibold">{{ t("web.feed.lastWords") }}</h2>
        <FeedWordList v-bind="listProps" :words="fresh.map((item) => ({ item }))" @open="wordFailed = null" @change="changeWord" />
        <button v-if="unsaved.length > 0" type="button" class="btn-secondary w-full sm:w-auto" :disabled="savingWord" @click="saveAll">{{ t("web.feed.saveAll") }}</button>
        <p role="status" :class="['text-sm', { 'text-danger': allFailed, 'sr-only': !allMessage }]">{{ allMessage }}</p>
      </div>
    </template>

    <div v-else-if="view && game" ref="table" class="game-type playing card scroll-mt-16 space-y-3 md:scroll-mt-4">
      <div class="status flex min-h-11 items-center gap-2 sm:gap-3">
        <button type="button" class="btn-icon shrink-0" :aria-label="t('web.feed.leave')" :title="t('web.feed.leave')" @click="open"><X class="size-5" aria-hidden="true" /></button>
        <div class="fullness min-w-0 flex-1">
          <p class="counts flex justify-between gap-2 text-sm text-ink-muted"><span class="level truncate max-sm:sr-only">{{ t("web.feed.level", { level: game.level }) }}</span><span class="shrink-0">{{ t("web.feed.eaten", { fed: eaten, goal: game.goal }) }}</span></p>
          <div class="mt-1 h-2 overflow-hidden rounded-full bg-line" aria-hidden="true"><div class="h-full rounded-full bg-hue-green transition-[width]" :style="{ width: `${(eaten / game.goal) * 100}%` }" /></div>
        </div>
        <!-- What the misses really cost: a star, or a life where the learner chose to play with three. -->
        <p class="left flex shrink-0 gap-0.5" role="img" :aria-label="t(game.threeLives ? 'web.feed.lives' : 'web.feed.starsLeft', { count: left })">
          <component :is="game.threeLives ? Heart : Star" v-for="n in FEED_STARS" :key="n" :class="['size-5', n > left ? 'text-control-line' : game.threeLives ? 'fill-current text-hue-red' : 'earned']" aria-hidden="true" />
        </p>
        <GameVoiceSwitch :access="audio" />
        <button type="button" class="btn-icon shrink-0" :aria-label="t('web.feed.pause')" :title="t('web.feed.pause')" :disabled="view.tone !== 'play'" @click="pause"><Pause class="size-4" aria-hidden="true" /></button>
      </div>
      <!-- The language stands in the order itself: apart from it, it was missed and a word in another language was fed. -->
      <div class="min-w-0">
        <h2 ref="clue" tabindex="-1" class="outline-none">
          <span class="flex flex-wrap items-center gap-x-2 text-sm text-ink-muted"><span class="wants">{{ wants }}</span> <LangBadge :code="view.item.lang" /></span>
          <!-- Never clamped, and a new element for every order: an iPhone painted a clamped word cut in mid-letter with room to spare. -->
          <span v-if="!view.item.byEar" :key="view.index" :class="['clue block break-words font-semibold', clueSize]">{{ view.item.clue }}</span>
        </h2>
        <!-- The height is held for a word with its meaning, so the stage stays put when they come. -->
        <div v-if="view.item.byEar" class="flex min-h-12 items-center gap-3">
          <button type="button" :class="['shrink-0', shownWord ? 'btn-icon' : 'btn-secondary']" :aria-label="t('web.feed.ear.again')" :title="t('web.feed.ear.again')" :aria-busy="speech === 'coming'" @click="repeat">
            <component :is="speech === 'coming' ? LoaderCircle : Volume2" :class="['size-5', { 'animate-spin': speech === 'coming' }]" aria-hidden="true" />
            <template v-if="!shownWord">{{ t("web.feed.ear.again") }}</template>
          </button>
          <p role="status" class="min-w-0 break-words leading-tight">
            <span v-if="shownWord" :lang="view.item.lang" class="block text-xl font-semibold leading-tight">{{ shownWord }}</span>
            <span v-if="view.tone !== 'play'" class="block text-sm">{{ view.item.clue }}</span>
          </p>
        </div>
      </div>
      <div class="stage-slot relative text-ink max-sm:-mx-2" :data-theme="sceneTime">
        <FeedStage :view="view" :label="[wants, view.item.byEar ? shownWord : view.item.clue, languageName(view.item.lang)].filter(Boolean).join(', ')" :seconds="seconds" :fullness="eaten / game.goal" :paused="paused || (speech === 'coming' && !written)" :calm="calm" :speaking="speech === 'speaking'" @play="play" />
        <div v-if="paused" class="absolute inset-0 grid place-content-center gap-4 rounded-2xl bg-surface-muted text-center">
          <p class="text-2xl font-semibold">{{ t("web.feed.paused") }}</p>
          <button ref="resumeButton" type="button" class="btn-primary" @click="resume">{{ t("web.feed.resume") }}</button>
        </div>
      </div>
      <!-- The height is held, so the stage stays put while messages change. The button is here, not on the picture: there it pushed the monster aside. -->
      <div class="answer flex min-h-[4.25rem] items-center justify-between gap-3">
        <p role="status" class="min-w-0 break-words text-sm font-semibold">{{ message }}</p>
        <button v-if="view.tone === 'missed'" ref="nextButton" type="button" class="next btn-primary shrink-0 whitespace-nowrap" :title="t('web.snake.next')" @click="next"><SkipForward class="next-icon hidden size-5" aria-hidden="true" /><span class="next-label">{{ t("web.snake.next") }}</span></button>
      </div>
    </div>

    <div v-else-if="phase === 'done' && game" class="card space-y-4">
      <div class="flex items-center gap-4">
        <div class="h-24 shrink-0"><FeedMonster :mood="won ? 'smile' : 'yuck'" /></div>
        <div class="min-w-0 space-y-1">
          <h2 ref="doneTitle" tabindex="-1" class="text-2xl font-semibold outline-none">{{ t(won ? "web.feed.won" : "web.feed.lost") }}</h2>
          <p v-if="won" class="flex gap-1" role="img" :aria-label="t('web.feed.stars', { count: feedStars(game) })">
            <Star v-for="n in FEED_STARS" :key="n" :class="['size-7', n <= feedStars(game) ? 'earned' : 'text-control-line']" aria-hidden="true" />
          </p>
        </div>
      </div>
      <p class="text-base text-ink-muted">
        {{ won ? t("web.feed.wonText", { level: game.level }) : t("web.feed.lostText", { fed: eaten, goal: game.goal }) }}
        <template v-if="reviewed > 0">{{ t("web.feed.reviewed", { count: reviewed }) }}</template>
      </p>
      <FeedLanguages :model-value="language" @update:model-value="pickLanguage" />
      <div class="flex flex-wrap gap-2">
        <div class="page-action max-sm:w-full">
          <button type="button" class="btn-primary max-sm:w-full" @click="playAgain">{{ won ? t("web.feed.nextLevel", { level }) : t("web.feed.retry") }}</button>
        </div>
        <button v-if="unsaved.length > 0" type="button" class="btn-secondary max-sm:w-full" :disabled="savingWord" @click="saveAll">{{ t("web.feed.saveAll") }}</button>
      </div>
      <p role="status" :class="['text-sm', { 'text-danger': allFailed, 'sr-only': !allMessage }]">{{ allMessage }}</p>
      <GameNext game="feed" :language="playedIn" :missed="missed" />
      <FeedWordList v-bind="listProps" :words="played" @open="wordFailed = null" @change="changeWord" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { FEED_STARS, type FeedItem, feedEaten, feedStars, feedStarsLeft, feedWon } from "@polyglot/core/word-feed";
import { ALL_LANGUAGES } from "@polyglot/core/word-snake";
import { Heart, LoaderCircle, Pause, SkipForward, Star, Volume2, X } from "lucide-vue-next";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { t } from "../lib/i18n";
import { feedWordKey } from "../lib/feed-store";
import { showPlansFor } from "../lib/paid-features";
import { pathStageIn } from "../lib/path-stage";
import { sceneTime } from "../lib/scene-time";
import { languageName } from "../lib/settings-store";
import { useFeedGame } from "../lib/use-feed-game";
import BackLink from "./BackLink.vue";
import FeedLanguages from "./FeedLanguages.vue";
import FeedMonster from "./FeedMonster.vue";
import FeedStage from "./FeedStage.vue";
import FeedWay from "./FeedWay.vue";
import FeedWordList from "./FeedWordList.vue";
import GameNext from "./GameNext.vue";
import GameVoiceSwitch from "./GameVoiceSwitch.vue";
import LangBadge from "./LangBadge.vue";
import MonsterLoader from "./MonsterLoader.vue";
import SceneTime from "./SceneTime.vue";

const {
  again,
  audio,
  byEar,
  calm,
  fresh,
  game,
  goOn,
  language,
  level,
  open,
  paused,
  phase,
  pickLanguage,
  pickWay,
  play,
  played,
  removeWord,
  repeat,
  restoreWord,
  saveFailed,
  saveState,
  saveWords,
  savingWord,
  seconds,
  send,
  speech,
  stars,
  start,
  threeLives,
  unsaved,
  view,
  written,
} = useFeedGame(pathStageIn(window.location.search));

const table = ref<HTMLElement | null>(null);
const clue = ref<HTMLElement | null>(null);
const nextButton = ref<HTMLElement | null>(null);
const resumeButton = ref<HTMLElement | null>(null);
const doneTitle = ref<HTMLElement | null>(null);
const wordFailed = ref<string | null>(null);
const allFailed = ref(false);
const allSaved = ref(false);

const eaten = computed(() => (game.value ? feedEaten(game.value) : 0));
const left = computed(() => (game.value ? feedStarsLeft(game.value) : 0));
const won = computed(() => game.value !== null && feedWon(game.value));
/** Due words named right: these the game has moved on in the learner's own review. */
const reviewed = computed(() => played.value.filter(({ item, result }) => result === "fed" && item.due).length);
/** The choice on the end screen is for the next game, so the language is read from the words. */
const playedIn = computed(() => {
  const [first, ...others] = new Set(game.value?.items.map((item) => item.lang));
  return first && others.length === 0 ? first : ALL_LANGUAGES;
});
const missed = computed(() =>
  played.value.flatMap(({ item, result }) =>
    result === "missed" && item.elsewhere && saveState(item) !== "removed" ? [item] : [],
  ),
);
const listProps = computed(() => ({
  audio: audio.value,
  stateOf: saveState,
  pending: savingWord.value,
  failed: wordFailed.value,
}));
const allMessage = computed(() =>
  allFailed.value ? t("web.common.error") : allSaved.value ? t("web.feed.savedAll") : "",
);

const wants = computed(() => {
  if (!view.value?.item.byEar) return t("web.feed.wants");
  return t(written.value ? "web.feed.ear.written" : "web.feed.ear.says");
});
/** By ear the word is seen once it was answered, or when it could not be heard. */
const shownWord = computed(() => {
  const now = view.value;
  return now?.item.byEar && (written.value || now.tone !== "play") ? now.item.answer : "";
});

const message = computed(() => {
  const now = view.value;
  if (!now || now.tone === "play") return "";
  if (now.tone === "fed") {
    const count = game.value?.streak ?? 0;
    return count > 1 ? t("web.feed.fedStreak", { count }) : t("web.feed.fed");
  }
  const { byEar: heard, lang, options, right } = now.item;
  const answer = options[right]?.text ?? now.item.answer;
  const given = now.choice === null ? undefined : options[now.choice];
  if (!given) return t("web.feed.late", { answer });
  // The word that was heard stands above with its meaning.
  if (heard) return t("web.feed.ear.wrong", { given: given.text, word: given.meaning });
  return given.lang === lang
    ? t("web.feed.wrong", { meaning: given.meaning, answer })
    : t("web.feed.wrongLang", { language: languageName(given.lang), answer });
});

async function changeWord(item: FeedItem, change: "save" | "remove" | "restore"): Promise<void> {
  const run = { save: (word: FeedItem) => saveWords([word]), remove: removeWord, restore: restoreWord }[change];
  const key = feedWordKey(item);
  if (!(await run(item))) wordFailed.value = key;
  else if (wordFailed.value === key) wordFailed.value = null;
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

const isOutside = (target: EventTarget | null) =>
  target instanceof Element && target !== document.body && !table.value?.contains(target);

watch(paused, async (now) => {
  if (!now) return;
  await nextTick();
  if (!isOutside(document.activeElement)) resumeButton.value?.focus({ preventScroll: true });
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

// Nobody watches a game in a hidden tab, or behind the menu that stays in reach while playing.
const onHidden = () => {
  if (document.hidden) pause();
};
const onFocus = (event: FocusEvent) => {
  if (isOutside(event.target)) pause();
};
onMounted(() => {
  document.addEventListener("visibilitychange", onHidden);
  document.addEventListener("focusin", onFocus);
  void open();
});
onBeforeUnmount(() => {
  document.removeEventListener("visibilitychange", onHidden);
  document.removeEventListener("focusin", onFocus);
});
</script>

<style scoped>
/* The outline carries the contrast a yellow star lacks on white. */
.earned {
  fill: var(--color-candy-yellow);
  color: var(--color-hue-yellow);
}
/* A finger on the stage never scrolls the page, so on a phone the card fills what the header and the dock leave, and
   the stage takes all of it that the words do not need. svh, not dvh: no resizing as Safari's bar folds. */
@media (max-width: 767px), ((max-height: 480px) and (orientation: landscape)) {
  .playing {
    --room: calc(100svh - 3.5rem - var(--dock-h, 0px) - 1rem);
    display: flex;
    flex-direction: column;
    /* Past this the picture would only grow emptier: a tablet upright. */
    min-height: min(var(--room), 42rem);
    padding: 0.75rem 1rem;
  }
  .playing > .stage-slot {
    display: grid;
    flex: 1 0 12rem;
  }
}
/* On its side: what the monster wants on the left, the stage on the right, whole however long the words beside it are. */
@media (max-height: 480px) and (orientation: landscape) {
  .playing {
    display: grid;
    grid-template: auto minmax(0, 1fr) auto / minmax(0, 3fr) minmax(0, 5fr);
    column-gap: 1rem;
  }
  .playing > :not(:first-child, .stage-slot) {
    margin-top: 0.5rem;
  }
  .playing > .stage-slot {
    grid-area: 1 / 2 / -1 / 3;
    align-self: start;
    height: calc(var(--room) - 1.5rem);
    margin: 0;
  }
  .status {
    flex-wrap: wrap;
    justify-content: space-between;
  }
  /* The buttons on one row, what they stand for on the next: side by side they do not fit this column. */
  .left,
  .fullness {
    order: 1;
  }
  .fullness {
    flex-basis: calc(100% - 5rem);
  }
  .level {
    @apply sr-only;
  }
}
/* With the header and the dock on a screen this low, only the word, its language and the bar are shown; the rest is read aloud. */
@media (max-width: 767px) and (max-height: 480px) and (orientation: landscape) {
  .playing {
    padding-block: 0.5rem;
  }
  .playing > .stage-slot {
    height: calc(var(--room) - 1rem);
  }
  .clue {
    line-height: 1.25;
  }
  /* Beside three buttons and the stars nothing would be left of the bar. */
  .status {
    row-gap: 0;
  }
  .left {
    order: 0;
  }
  .fullness {
    flex-basis: 100%;
  }
  .counts,
  .wants {
    @apply sr-only;
  }
}
/* From this width there is no header, and the menu stands at the side. */
@media (min-width: 768px) and (max-height: 480px) and (orientation: landscape) {
  .playing {
    --room: calc(100svh - 2rem);
  }
}
/* A small phone, or any on its side: a named button has no room under the picture, so an icon stands beside the monster. */
@media (max-width: 767px) and (max-height: 600px), ((max-height: 480px) and (orientation: landscape)) {
  .answer {
    position: relative;
    min-height: 3rem;
  }
  .next {
    position: absolute;
    right: 0;
    bottom: calc(100% + 1.25rem);
    z-index: 3;
    width: 2.75rem;
    height: 2.75rem;
    padding: 0;
  }
  .next-icon {
    display: block;
  }
  .next-label {
    @apply sr-only;
  }
}
@media (max-height: 480px) and (orientation: landscape) {
  .playing > .answer {
    position: static;
  }
  .playing {
    position: relative;
  }
  .next {
    right: 1.5rem;
    top: calc(var(--room) - 4.25rem);
    bottom: auto;
  }
}
</style>
