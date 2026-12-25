<template>
  <section class="space-y-4">
    <BackLink href="/learn/games/" :label="t('web.learn.hub.group.play')" />
    <h1 class="page-title">{{ t("web.lock.title") }}</h1>

    <div v-if="phase === 'loading'" class="card"><MonsterLoader :label="t('web.common.loading')" /></div>
    <div v-else-if="phase === 'failed'" role="alert" class="card space-y-4">
      <p class="text-base">{{ t("web.common.error") }}</p>
      <button type="button" class="btn-primary" @click="retry">{{ t("web.common.retry") }}</button>
    </div>

    <div v-else-if="phase === 'playing' && lock" ref="board" class="card game scroll-mt-20 space-y-4 md:scroll-mt-6">
      <div class="flex items-center justify-between gap-x-4">
        <StepProgress :current="index + 1" :total="LOCKS_PER_GAME" />
        <GameLanguage compact :code="language" @pick="playInLanguage" />
      </div>

      <LockOpened v-if="lock.outcome === 'opened'" :last="isLast" @next="goOn" />
      <div v-else class="table gap-6">
        <div class="min-w-0 space-y-3">
          <!-- The numbered sentences speak for themselves; on a phone a title over them only pushed the lock down. -->
          <h2 ref="heading" tabindex="-1" class="sr-only">{{ t("web.lock.clues") }}</h2>
          <LangBadge v-if="language === ALL_LANGUAGES" :code="lock.lang" />
          <div v-if="story" class="space-y-1">
            <p :lang="lock.lang" class="break-words text-xl font-semibold">{{ story.intro }}</p>
            <p v-if="ownStory" :lang="into" class="break-words text-sm text-ink-muted">{{ ownStory.intro }}</p>
          </div>
          <ol class="space-y-2">
            <li
              v-for="(clue, i) in lock.clues"
              :key="i"
              ref="clueRows"
              tabindex="-1"
              :class="['flex min-h-14 items-center outline-none focus-visible:ring-2 focus-visible:ring-ring gap-3 rounded-2xl px-4 py-2', against === i ? 'bg-danger-soft' : 'bg-surface-muted']"
            >
              <span class="w-5 shrink-0 text-base font-semibold" aria-hidden="true">
                <X v-if="against === i" class="size-5 text-danger" /><template v-else>{{ i + 1 }}</template>
              </span>
              <ClueText class="flex-1" :clue="clue" :lang="lock.lang" :into="into" :translated="isTranslated(i)" />
              <button v-if="!isTranslated(i)" type="button" class="btn-icon" :aria-label="t('web.lock.translate', { n: i + 1 })" :title="t('web.games.reveal')" @click="showTranslation(i)">
                <Languages class="size-4" aria-hidden="true" />
              </button>
            </li>
          </ol>
        </div>

        <div class="min-w-0 space-y-4">
          <WordLock
            v-if="story"
            :key="`words-${index}`"
            :text="story"
            :lang="lock.lang"
            :translation="ownStory"
            :into="into"
            :chosen="lock.dials"
            :open="lock.outcome !== null"
            :shut="against !== null"
            :label="t('web.lock.title')"
            @turn="turn"
            @submit="open"
          />
          <CodeLock v-else :key="`digits-${index}`" :dials="lock.dials" :open="lock.outcome !== null" :shut="against !== null" :label="t('web.lock.title')" @turn="turn" @submit="open" />
          <!-- The height of two lines is held, so the buttons stay where the finger left them. -->
          <div role="status" class="grid min-h-12 place-items-center text-center text-base">
            <p v-if="lock.outcome" class="break-words">
              {{ t("web.lock.code", { code: sayAnswer(lock.theme, lock.code, lock.lang) }) }}
            </p>
            <div v-else-if="against !== null" class="min-w-0 space-y-2">
              <p class="text-danger">{{ t("web.lock.against", { n: against + 1 }) }}</p>
              <!-- On a phone the clues are above the screen by now, and a number alone says nothing. -->
              <ClueText v-if="brokenClue" class="said rounded-2xl bg-danger-soft px-4 py-2" :clue="brokenClue" :lang="lock.lang" :into="into" :translated="isTranslated(against)" />
            </div>
          </div>
          <div class="flex flex-wrap justify-center gap-2">
            <button v-if="lock.outcome" ref="nextButton" type="button" class="btn-primary flex-1" @click="goOn">{{ t(isLast ? "web.welcome.finish" : "web.lock.next") }}</button>
            <template v-else>
              <button type="button" class="btn-primary flex-1" :disabled="!isSet" @click="open">{{ t("web.lock.open") }}</button>
              <button v-if="story && !ownStory" type="button" class="btn-secondary" @click="translate(WORDS)"><Languages class="size-4 shrink-0" aria-hidden="true" />{{ t("web.lock.words") }}</button>
              <button type="button" class="btn-secondary" @click="giveUp">{{ t("web.lock.show") }}</button>
              <button v-if="lock.misses > 0" type="button" class="btn-secondary" @click="pass">{{ t("web.snake.skip") }}</button>
            </template>
          </div>
        </div>
      </div>
    </div>

    <div v-else class="card space-y-5">
      <template v-if="phase === 'done'">
        <div class="flex items-center gap-4">
          <MonsterFigure class="h-20 shrink-0" :monster="ownMonster" face="happy" />
          <div class="min-w-0 space-y-1">
            <h2 ref="heading" tabindex="-1" class="text-2xl font-semibold outline-none">{{ t("web.snake.done") }}</h2>
            <p class="text-base text-ink-muted">{{ t("web.lock.result", { clean, total: LOCKS_PER_GAME }) }}</p>
          </div>
        </div>
        <div v-if="toRemember.length > 0" class="space-y-2">
          <h3 class="text-xl font-semibold">{{ t("web.lock.remember") }}</h3>
          <ul class="divide-y divide-line">
            <li v-for="({ clue, lang }, i) in toRemember" :key="i" class="py-3"><ClueText :clue="clue" :lang="lang" :into="into" translated /></li>
          </ul>
        </div>
      </template>
      <div v-else class="flex items-center gap-4">
        <MonsterFigure class="h-20 shrink-0" :monster="ownMonster" face="think" />
        <p class="min-w-0 text-base">{{ t("web.lock.intro") }}</p>
      </div>

      <FeedLanguages :model-value="language" @update:model-value="playIn" />
      <div role="group" aria-labelledby="lock-level" class="space-y-2">
        <p id="lock-level" class="text-base font-medium">{{ t("web.lock.level") }}</p>
        <div class="flex flex-wrap gap-2">
          <ToggleChip v-for="option in LOCK_LEVELS" :key="option" :pressed="level === option" @click="choose(option)">{{ t(`web.lock.level.${option}`) }}</ToggleChip>
        </div>
        <p class="min-h-12 text-base text-ink-muted" aria-live="polite">{{ t(`web.lock.about.${level}`) }}</p>
      </div>
      <div class="page-action">
        <button type="button" class="btn-primary w-full sm:w-auto" @click="begin">{{ t(phase === "done" ? "web.snake.again" : "web.feed.start") }}</button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ALL_LANGUAGES } from "@polyglot/core/word-snake";
import { Languages, X } from "lucide-vue-next";
import { computed, nextTick, onMounted, ref, useTemplateRef } from "vue";
import { sayAnswer, storyText } from "../lib/code-lock/books";
import type { LockLang } from "../lib/code-lock/numbers";
import { LOCK_LEVELS } from "../lib/code-lock/puzzle";
import { isLockLang } from "../lib/code-lock/sayings";
import { lang as siteLang, t } from "../lib/i18n";
import { ownMonster } from "../lib/own-monster";
import { settings } from "../lib/settings-store";
import { LOCKS_PER_GAME, useLockGame, WORDS } from "../lib/use-lock-game";
import BackLink from "./BackLink.vue";
import ClueText from "./ClueText.vue";
import CodeLock from "./CodeLock.vue";
import FeedLanguages from "./FeedLanguages.vue";
import GameLanguage from "./GameLanguage.vue";
import LangBadge from "./LangBadge.vue";
import LockOpened from "./LockOpened.vue";
import MonsterFigure from "./MonsterFigure.vue";
import MonsterLoader from "./MonsterLoader.vue";
import StepProgress from "./StepProgress.vue";
import ToggleChip from "./ToggleChip.vue";
import WordLock from "./WordLock.vue";

/** What clues are translated into; the site's language stands in for one the game does not speak. */
const into = computed<LockLang>(
  () => [settings.value?.nativeLang ?? "", siteLang.value].find(isLockLang) ?? "en",
);

const {
  against,
  choose,
  clean,
  index,
  isSet,
  language,
  level,
  lock,
  next,
  phase,
  playIn,
  resume,
  retry,
  showCode,
  skip,
  start,
  toRemember,
  translate,
  tryCode,
  turn,
} = useLockGame(
  () => settings.value?.learningLangs ?? [],
  () => into.value,
);
onMounted(resume);

const board = useTemplateRef<HTMLElement>("board");
const heading = useTemplateRef<HTMLElement>("heading");
const clueRows = useTemplateRef<HTMLElement[]>("clueRows");
const nextButton = useTemplateRef<HTMLElement>("nextButton");
const isLast = computed(() => index.value === LOCKS_PER_GAME - 1);

const brokenClue = computed(() => (against.value === null ? undefined : lock.value?.clues[against.value]));

const story = computed(() => (lock.value ? storyText(lock.value.theme, lock.value.lang) : null));
/** The story in the learner's own language, once they asked for its words. */
const ownStory = computed(() =>
  lock.value?.translated.includes(WORDS) ? storyText(lock.value.theme, into.value) : null,
);

/** Translations opened after the lock: free to look at, and not all at once, since they would push the lock down. */
const lookedUp = ref<number[]>([]);
const isTranslated = (clue: number): boolean =>
  lock.value?.translated.includes(clue) === true || lookedUp.value.includes(clue);

// Every press here takes its own button away, so focus goes to what took its place.
async function focusHeading(): Promise<void> {
  await nextTick();
  heading.value?.focus();
}

async function begin(): Promise<void> {
  await start();
  await focusHeading();
}

async function pass(): Promise<void> {
  skip();
  await focusHeading();
}

async function goOn(): Promise<void> {
  next();
  lookedUp.value = [];
  await focusHeading();
}

async function playInLanguage(code: string): Promise<void> {
  await playIn(code);
  await focusHeading();
}

async function showTranslation(clue: number): Promise<void> {
  if (lock.value?.outcome) lookedUp.value = [...lookedUp.value, clue];
  else translate(clue);
  await nextTick();
  clueRows.value?.[clue]?.focus({ preventScroll: true });
}

async function open(): Promise<void> {
  tryCode();
  if (lock.value?.outcome !== "opened") return;
  await nextTick();
  // The board has just become much shorter, and the learner stood at its bottom.
  board.value?.scrollIntoView({ block: "start" });
}

async function giveUp(): Promise<void> {
  showCode();
  await nextTick();
  nextButton.value?.focus({ preventScroll: true });
}
</script>

<style scoped>
.game {
  container-type: inline-size;
}
.table {
  display: grid;
}
/* By the room the card has, not by the screen: beside the open menu a tablet's card is a phone's. */
@container (min-width: 36rem) {
  .table {
    grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
    /* A translation opened among the clues must not move the lock beside them. */
    align-items: start;
  }
  /* The clue itself stands marked beside the lock. */
  .said {
    display: none;
  }
}
</style>
